import "server-only";
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from "next/headers";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getAccountConfig, hexKey } from "./config";
import { makeAccountClient, makeStatelessClient } from "./supabase";

export type AccountSummary = {
  id: string;
  display_name: string | null;
  state: "active" | "deleting" | "suspended";
};

export type AccountActor = { client: SupabaseClient; user: User; sessionId: string; account: AccountSummary | null };
export type AccountMembership = {
  status: string; plan_label: string | null; renewal_at: string | null; cancel_at_period_end: boolean;
};
export type AccountView = {
  state: "disabled" | "signed-out" | "pending" | "active" | "unavailable";
  googleEnabled: boolean;
  googleRegistrationEnabled?: boolean;
  registrationEnabled: boolean;
  deletionEnabled: boolean;
  recoveryEnabled?: boolean;
  canRequestRecovery?: boolean;
  exportEmailEnabled?: boolean;
  exportAvailable?: boolean;
  googleLinked?: boolean;
  billingEnabled?: boolean;
  hasBillingCustomer?: boolean;
  billingPlans?: { id: string; label: string; amount: number; currency: string; interval: string; intervalCount: number }[];
  email?: string;
  account?: AccountSummary;
  profile?: Record<string, string | null>;
  preferences?: Record<string, string | null>;
  membership?: AccountMembership | null;
  deletion?: { id: string; state: "code" | "verified" | "archive_ready" | "queued"; canResend: boolean };
  entitlements?: { feature: string; valid_until: string; usage_limit: number | null }[];
};

export const recoveryCookie = "ce-recovery";
export const linkCookie = "ce-google-link";
export const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function issueRecovery(actor: AccountActor): string | null {
  const secret = hexKey(process.env.COURTEDGE_INVITE_KEY);
  if (!secret) return null;
  const expires = String(Date.now() + 600_000);
  const signature = createHmac('sha256', secret).update(`recovery:${actor.user.id}:${actor.sessionId}:${expires}`).digest('hex');
  return `${expires}.${signature}`;
}

export function canRecover(actor: AccountActor, ticket: string | undefined): boolean {
  const secret = hexKey(process.env.COURTEDGE_INVITE_KEY);
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(ticket ?? '');
  if (!secret || !match || Number(match[1]) <= Date.now()) return false;
  const expected = createHmac('sha256', secret).update(`recovery:${actor.user.id}:${actor.sessionId}:${match[1]}`).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'));
}

export async function createAccountServerClient() {
  const config = getAccountConfig();
  if (!config) return null;
  const jar = await cookies();
  return makeAccountClient(config, {
    getAll: () => jar.getAll(),
    setAll(items) {
      try {
        for (const { name, value, options } of items) jar.set(name, value, options);
      } catch {
        // Server Components only read. Proxy handles refresh writes.
      }
    },
  });
}

export function getAccountAdmin(): SupabaseClient | null {
  const config = getAccountConfig();
  const key = process.env.COURTEDGE_SUPABASE_SERVER_KEY;
  if (!config || !key || (config.mode !== "local" && !key.startsWith("sb_secret_"))) return null;
  return makeStatelessClient(config.url, key);
}

export async function getAccountActor(): Promise<AccountActor | null> {
  const client = await createAccountServerClient();
  if (!client) return null;
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError && (userError.status === 0 || (userError.status ?? 0) >= 500)) throw new Error('Identity unavailable');
  if (userError || !user?.email_confirmed_at || !user.email) return null;
  const { data, error } = await client.auth.getClaims();
  const sessionId = data?.claims.session_id;
  if (error || data?.claims.sub !== user.id || typeof sessionId !== "string" || !uuidPattern.test(sessionId)) return null;
  const { data: account, error: accountError } = await client.rpc("ce_my_account").maybeSingle<AccountSummary>();
  if (accountError) throw new Error("Account lookup failed");
  return { client, user, sessionId, account };
}

export async function freshPassword(actor: AccountActor, password: string): Promise<boolean> {
  const config = getAccountConfig();
  if (!config || !actor.user.email || password.length < 1 || password.length > 128) return false;
  const probe = makeStatelessClient(config.url, config.publishableKey);
  const { data, error } = await probe.auth.signInWithPassword({ email: actor.user.email, password });
  if (error || !data.session) return false;
  const { error: revokeError } = await probe.auth.signOut({ scope: "local" });
  return !revokeError && data.user?.id === actor.user.id;
}

export async function getAccountView(includeBilling = false): Promise<AccountView> {
  const config = getAccountConfig();
  const { fixtureMailConfigured, isFixtureEmail } = await import('./fixtureMail');
  const fixtureIdentity = Boolean(config?.fixtureEnabled && getAccountAdmin() && hexKey(process.env.COURTEDGE_INVITE_KEY) && fixtureMailConfigured());
  const flags = {
    googleEnabled: config?.googleEnabled === true,
    googleRegistrationEnabled: Boolean(config?.googleRegistrationEnabled && getAccountAdmin() && hexKey(process.env.COURTEDGE_INVITE_KEY)),
    registrationEnabled: fixtureIdentity,
    canRequestRecovery: fixtureIdentity,
    deletionEnabled: false,
  };
  if (!config) return { state: "disabled", ...flags };
  try {
    const actor = await getAccountActor();
    if (!actor) return { state: "signed-out", ...flags };
    const { user, account, client } = actor;
    if (!account) return { state: "pending", ...flags, email: user.email };
    const { deletionAvailable, getDeletionView } = await import("./lifecycle");
    const fixturePrivacyEnabled = Boolean(deletionAvailable() && user.email && isFixtureEmail(user.email));
    const [profile, preferences, membership, entitlements, deletion, jar] = await Promise.all([
      client.from("ce_profiles").select("experience,competitive_level,rating,dominant_hand,backhand,surface,play_frequency,practice_frequency,goals,improvement").eq("account_id", account.id).maybeSingle(),
      client.from("ce_preferences").select("scoring_format,third_set_format").eq("account_id", account.id).maybeSingle(),
      client.from("ce_memberships").select("status,plan_label,renewal_at,cancel_at_period_end").eq("account_id", account.id).maybeSingle<AccountMembership>(),
      client.from("ce_entitlements").select("feature,valid_until,usage_limit").eq("account_id", account.id),
      fixturePrivacyEnabled ? getDeletionView(actor) : undefined,
      cookies(),
    ]);
    const billing = includeBilling ? await (await import('./billing')).billingView(actor) : {};
    return {
      state: "active", ...flags, email: user.email, account,
      ...billing,
      recoveryEnabled: canRecover(actor, jar.get(recoveryCookie)?.value),
      deletionEnabled: fixturePrivacyEnabled,
      exportEmailEnabled: fixturePrivacyEnabled,
      exportAvailable: account.state === 'active',
      googleLinked: user.identities?.some(identity => identity.provider === 'google'),
      deletion,
      profile: profile.data ?? undefined,
      preferences: preferences.data ?? undefined,
      membership: membership.error || account.state !== "active" ? undefined : membership.data,
      entitlements: entitlements.error ? undefined : entitlements.data,
    };
  } catch {
    return { state: "unavailable", ...flags };
  }
}

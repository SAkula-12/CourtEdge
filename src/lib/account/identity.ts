import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeCacheCleanup, cancelSignoutCleanup } from "./cleanup";
import { getAccountConfig, hexKey, type AccountConfig } from "./config";
import { accountRedirect, providerNavigation } from "./http";
import { canRecover, createAccountServerClient, freshPassword, getAccountActor, getAccountAdmin, issueRecovery, linkCookie, recoveryCookie, uuidPattern } from "./session";
import { accountCookieOptions } from "./supabase";

const emailPattern = /^[^\s@<>\x00-\x1f\x7f]+@[^\s@<>\x00-\x1f\x7f]+\.[^\s@<>\x00-\x1f\x7f]+$/u;
const fixturePattern = /@(?:[a-z0-9-]+\.)*example\.test$/i;
const googleInviteCookie = 'ce-google-invite';
const digestPattern = /^[a-f0-9]{64}$/;
export function normalizedEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

function validNewPassword(password: string): boolean {
  return Array.from(password).length >= 12 && new TextEncoder().encode(password).length <= 72;
}

async function allowAttempt(purpose: string, email: string, maxHits: number): Promise<boolean> {
  const admin = getAccountAdmin();
  const key = hexKey(process.env.COURTEDGE_INVITE_KEY);
  if (!admin || !key) return false;
  const recipient = createHmac("sha256", key).update("rate:" + email).digest("hex");
  const global = await admin.rpc("ce_take_rate_limit", { bucket_key: purpose + ":all", max_hits: 100, seconds: 900 });
  if (global.error || global.data !== true) return false;
  const perAddress = await admin.rpc("ce_take_rate_limit", { bucket_key: purpose + ":" + recipient, max_hits: maxHits, seconds: 900 });
  return !perAddress.error && perAddress.data === true;
}

async function fixtureLink(config: AccountConfig, email: string, hash: string, purpose: "signup" | "recovery"): Promise<boolean> {
  const { sendFixtureMail } = await import("./fixtureMail");
  const link = new URL("/api/account/callback", config.appOrigin);
  link.hash = purpose + '.' + hash;
  return sendFixtureMail(email, purpose === "recovery" ? "Reset your CourtEdge password" : "Verify your CourtEdge email", link.href);
}

export async function register(form: URLSearchParams, config: AccountConfig) {
  if (!config.fixtureEnabled) return accountRedirect("/account/register", "unavailable");
  const email = normalizedEmail(form.get("email") ?? "");
  const password = form.get("password") ?? "";
  const invite = form.get("invite_code") ?? "";
  const key = hexKey(process.env.COURTEDGE_INVITE_KEY);
  const admin = getAccountAdmin();
  const { fixtureMailConfigured } = await import("./fixtureMail");
  if (!admin || !key || !fixtureMailConfigured()) return accountRedirect("/account/register", "unavailable");
  if (!email || !fixturePattern.test(email) || !validNewPassword(password) || !/^[A-Za-z0-9_-]{32,128}$/.test(invite)) {
    return accountRedirect("/account/register", "request-failed");
  }
  if (!await allowAttempt("invite", email, 5)) return accountRedirect("/account/register", "request-failed");
  const digest = createHmac("sha256", key).update("invite:" + invite).digest("hex");
  const lease = randomUUID();
  const reservation = await admin.rpc("ce_reserve_invite", { digest, address: email, lease });
  if (reservation.error) return accountRedirect("/account/register", "request-failed");
  if (reservation.data !== true) {
    const retry = await admin.rpc('ce_retry_invite', { p_digest: digest, p_email: email });
    if (retry.error || typeof retry.data !== 'string') return accountRedirect('/account/register', 'request-failed');
    const link = await admin.auth.admin.generateLink({ type: 'signup', email, password });
    if (link.error || link.data.user.id !== retry.data || !link.data.properties.hashed_token) return accountRedirect('/account/register', 'request-failed');
    const sent = await fixtureLink(config, email, link.data.properties.hashed_token, 'signup');
    return accountRedirect('/account/login', sent ? 'confirm-email' : 'delivery-failed');
  }
  const marker = createHmac('sha256', key).update('invite-enrollment:' + invite).digest('hex');
  const unfinished = await admin.rpc('ce_invite_unfinished', { p_digest: digest, p_lease: lease, p_marker: marker });
  if (unfinished.error) return accountRedirect('/account/register', 'request-failed');
  let subject = typeof unfinished.data === 'string' ? unfinished.data : null;
  if (!subject) {
    // Creating a user rejects duplicate addresses. Generating a link can reuse one.
    const created = await admin.auth.admin.createUser({
      email, password, email_confirm: false, user_metadata: { ce_enrollment: marker },
    });
    if (created.error || !created.data.user || created.data.user.user_metadata?.ce_enrollment !== marker) {
      return accountRedirect('/account/register', 'request-failed');
    }
    subject = created.data.user.id;
  }
  const link = await admin.auth.admin.generateLink({ type: 'signup', email, password });
  if (link.error || !link.data.user?.id || !link.data.properties?.hashed_token) return accountRedirect("/account/register", "request-failed");
  if (link.data.user.user_metadata?.ce_enrollment !== marker ||
      link.data.user.id !== subject) return accountRedirect('/account/register', 'request-failed');
  const enrolled = await admin.rpc("ce_finish_invite", { digest, lease, subject: link.data.user.id });
  if (enrolled.error || enrolled.data !== true) return accountRedirect("/account/register", "request-failed");
  const sent = await fixtureLink(config, email, link.data.properties.hashed_token, 'signup');
  return accountRedirect("/account/login", sent ? "confirm-email" : "delivery-failed");
}

function inviteBinding(key: Buffer, context: string, value: string): string {
  return createHmac('sha256', key).update(context + ':' + value).digest('hex');
}

export async function registerGoogle(form: URLSearchParams, config: AccountConfig, client: SupabaseClient) {
  const fail = () => accountRedirect('/account/register', 'request-failed');
  const admin = getAccountAdmin();
  const key = hexKey(process.env.COURTEDGE_INVITE_KEY);
  if (!config.googleRegistrationEnabled || !admin || !key) return accountRedirect('/account/register', 'unavailable');
  await clearGoogleIntent(config);
  const email = normalizedEmail(form.get('email') ?? '');
  const invite = form.get('invite_code') ?? '';
  if (!email || !/^[A-Za-z0-9_-]{32,128}$/.test(invite) || !await allowAttempt('google-invite', email, 5)) return fail();

  const digest = inviteBinding(key, 'invite', invite);
  const marker = inviteBinding(key, 'google-enrollment', digest);
  const lease = randomUUID();
  const reserved = await admin.rpc('ce_google_invite_reserve', { p_digest: digest, p_email: email, p_lease: lease });
  if (reserved.error || reserved.data !== true) return fail();
  const pending = await admin.rpc('ce_google_invite_subject', { p_digest: digest, p_lease: lease, p_marker: marker });
  if (pending.error) return fail();
  let subject = typeof pending.data === 'string' ? pending.data : null;
  if (!subject) {
    const created = await admin.auth.admin.createUser({
      email, email_confirm: false, app_metadata: { ce_google_enrollment: marker },
    });
    if (created.error || !created.data.user || created.data.user.app_metadata.ce_google_enrollment !== marker) return fail();
    subject = created.data.user.id;
  }
  if (!uuidPattern.test(subject)) return fail();
  const result = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: config.appOrigin + '/api/account/callback', skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (result.error || !result.data.url || new URL(result.data.url).origin !== config.url) return fail();
  const intent = [digest, lease, subject].join('.');
  (await cookies()).set(googleInviteCookie, intent + '.' + inviteBinding(key, 'google-intent', intent),
    { ...accountCookieOptions(config), maxAge: 600 });
  return providerNavigation(result.data.url);
}

async function finishGoogleRegistration(config: AccountConfig, intent: string, providerUserId: string | undefined): Promise<boolean> {
  const key = hexKey(process.env.COURTEDGE_INVITE_KEY);
  const admin = getAccountAdmin();
  if (!config.googleRegistrationEnabled || !key || !admin) return false;
  const parts = intent.split('.');
  const [digest, lease, subject, signature] = parts;
  if (parts.length !== 4 || !digestPattern.test(digest) || !uuidPattern.test(lease) || !uuidPattern.test(subject) ||
      !digestPattern.test(signature) || subject !== providerUserId) return false;
  const expected = inviteBinding(key, 'google-intent', parts.slice(0, 3).join('.'));
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) return false;
  const actor = await getAccountActor();
  if (!actor || actor.account || actor.user.id !== subject) return false;
  const { data, error } = await admin.rpc('ce_google_invite_finish', {
    p_digest: digest, p_lease: lease, p_marker: inviteBinding(key, 'google-enrollment', digest),
    p_subject: subject, p_session: actor.sessionId,
  });
  return !error && data === true;
}

export async function login(form: URLSearchParams, client: SupabaseClient) {
  const email = normalizedEmail(form.get("email") ?? "");
  const password = form.get("password") ?? "";
  if (!email || !password || password.length > 128 || !await allowAttempt("login", email, 12)) {
    return accountRedirect("/account/login", "request-failed");
  }
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return accountRedirect("/account/login", "request-failed");
  if (data.user) await cancelSignoutCleanup(data.user.id);
  return accountRedirect("/account", "signed-in");
}

export async function recovery(form: URLSearchParams, config: AccountConfig) {
  const email = normalizedEmail(form.get("email") ?? "");
  const admin = getAccountAdmin();
  if (!config.fixtureEnabled || !admin) return accountRedirect("/account/recover", "unavailable");
  if (email && fixturePattern.test(email) && await allowAttempt("recover", email, 3)) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (!error && data.user.email_confirmed_at && data.properties.verification_type === "recovery") {
      await fixtureLink(config, email, data.properties.hashed_token, "recovery");
    }
  }
  // A single generic response avoids disclosing whether the recipient exists.
  return accountRedirect("/account/recover", "recovery-sent");
}

export async function updatePassword(form: URLSearchParams, config: AccountConfig) {
  const jar = await cookies();
  const actor = await getAccountActor();
  const password = form.get("password") ?? "";
  if (actor?.account?.state !== "active" || !canRecover(actor, jar.get(recoveryCookie)?.value) || !validNewPassword(password)) {
    return accountRedirect("/account/password", "request-failed");
  }
  const { error } = await actor.client.auth.updateUser({ password });
  if (error) return accountRedirect("/account/password", "request-failed");
  const revoked = await actor.client.rpc("ce_revoke_sessions", { all_devices: true });
  if (revoked.error) return accountRedirect("/account/password", "session-revocation-failed");
  jar.set(recoveryCookie, "", { ...accountCookieOptions(config), maxAge: 0 });
  if (config.fixtureEnabled && actor.user.email) {
    const { sendFixtureMail } = await import('./fixtureMail');
    await sendFixtureMail(actor.user.email, 'CourtEdge password changed', 'Your CourtEdge development account password was changed.');
  }
  return logout(actor.client, true, actor.user.id);
}

export async function google(form: URLSearchParams, config: AccountConfig, client: SupabaseClient, link: boolean) {
  if (!config.googleEnabled) return accountRedirect("/account/login", "unavailable");
  await clearGoogleIntent(config);
  const redirectTo = config.appOrigin + "/api/account/callback";
  const options = { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } };
  const actor = link ? await getAccountActor() : null;
  if (link && (actor?.account?.state !== "active" || !await freshPassword(actor, form.get("password") ?? ""))) {
    return accountRedirect("/account?section=security", "request-failed");
  }
  const result = actor && link
    ? await actor.client.auth.linkIdentity({ provider: "google", options })
    : await client.auth.signInWithOAuth({ provider: "google", options });
  if (result.error || !result.data.url) return accountRedirect("/account/login", "request-failed");
  const url = new URL(result.data.url);
  if (url.origin !== config.url && url.origin !== "https://accounts.google.com") return accountRedirect("/account/login", "request-failed");
  if (actor && link) {
    (await cookies()).set(linkCookie, actor.user.id, { ...accountCookieOptions(config), maxAge: 300 });
  }
  return providerNavigation(url.href);
}

export function isOAuthFailure(query: URLSearchParams): boolean {
  return ['error', 'error_code', 'error_description'].some(name => query.has(name));
}

async function clearGoogleIntent(config: AccountConfig): Promise<void> {
  const jar = await cookies();
  for (const name of [linkCookie, googleInviteCookie]) {
    if (jar.has(name)) jar.set(name, '', { ...accountCookieOptions(config), maxAge: 0 });
  }
}

export async function logout(client: SupabaseClient, allDevices: boolean, accountId?: string) {
  const { error } = await client.auth.signOut({ scope: allDevices ? "global" : "local" });
  if (error) return accountRedirect("/account?section=security", "session-revocation-failed");
  if (accountId && await authorizeCacheCleanup(accountId, "signout")) return accountRedirect("/account/court/cleanup");
  return accountRedirect("/account", "signed-out");
}

export async function callback(request: Request, fields?: URLSearchParams) {
  const config = getAccountConfig();
  const client = await createAccountServerClient();
  if (!config || !client) return accountRedirect("/account", "unavailable");
  const query = new URL(request.url).searchParams;
  const code = query.get("code");
  const hash = fields?.get('token_hash');
  const type = fields?.get('type');
  const jar = await cookies();
  const linkedOwner = jar.get(linkCookie)?.value;
  const inviteIntent = jar.get(googleInviteCookie)?.value;
  if (!fields && isOAuthFailure(query)) {
    await clearGoogleIntent(config);
    return accountRedirect(inviteIntent ? '/account/register' : '/account/login', 'request-failed');
  }
  let result;
  if (!fields && code && code.length <= 256 && config.googleEnabled) {
    result = await client.auth.exchangeCodeForSession(code);
  } else if (hash && /^[A-Za-z0-9_-]{20,128}$/.test(hash) && !code && config.fixtureEnabled &&
    (type === 'signup' || type === 'recovery')) {
    result = await client.auth.verifyOtp({ token_hash: hash, type });
  }
  if (linkedOwner || inviteIntent) await clearGoogleIntent(config);
  if (!result || result.error || (linkedOwner && (!code || result.data.user?.id !== linkedOwner)) ||
      (inviteIntent && (!code || fields || !await finishGoogleRegistration(config, inviteIntent, result.data.user?.id)))) {
    if (result?.data.session) await client.auth.signOut({ scope: "local" });
    return accountRedirect(inviteIntent ? '/account/register' : '/account/login', 'request-failed');
  }
  const actor = await getAccountActor();
  if (actor?.account?.state !== "active" ||
      (linkedOwner && !actor.user.identities?.some(identity => identity.provider === 'google'))) {
    await client.auth.signOut({ scope: "local" });
    return accountRedirect("/account/login", "request-failed");
  }
  await cancelSignoutCleanup(actor.user.id);
  if (type === "recovery" && hash) {
    const ticket = issueRecovery(actor);
    if (!ticket) return logout(actor.client, false, actor.user.id);
    jar.set(recoveryCookie, ticket, { ...accountCookieOptions(config), maxAge: 600 });
    return accountRedirect("/account/password");
  }
  if (linkedOwner && config.fixtureEnabled && actor.user.email) {
    const { sendFixtureMail } = await import('./fixtureMail');
    await sendFixtureMail(actor.user.email, 'Google sign-in linked to CourtEdge', 'Google sign-in was linked to your CourtEdge development account.');
  }
  return linkedOwner ? accountRedirect('/account?section=security', 'linked') : accountRedirect('/account', 'signed-in');
}

import { accountForm, accountJson, accountRedirect, sameAccountOrigin } from '@/lib/account/http';
import { getAccountConfig } from '@/lib/account/config';
import { google, login, logout, recovery, register, registerGoogle, updatePassword } from '@/lib/account/identity';
import { createAccountServerClient, getAccountActor } from '@/lib/account/session';

const choices = {
  experience: ['beginner', 'developing', 'experienced'],
  competitive_level: ['recreational', 'club', 'school', 'tournament'],
  dominant_hand: ['right', 'left', 'both'],
  backhand: ['one-handed', 'two-handed'],
  surface: ['hard', 'clay', 'grass', 'other'],
  play_frequency: ['occasional', 'weekly', 'several'],
  practice_frequency: ['occasional', 'weekly', 'several'],
};

const rules = {
  scoring_format: ['ad', 'no-ad'],
  third_set_format: ['full-set', '10-point-match-tiebreak'],
};

function settings(form: URLSearchParams, allowed: Record<string, string[]>, limits: Record<string, number> = {}) {
  const result: Record<string, string | null> = {};
  for (const [column, values] of Object.entries(allowed)) {
    const value = form.get(column);
    if (value && !values.includes(value)) throw new Error('Invalid selection');
    result[column] = value || null;
  }
  for (const [column, limit] of Object.entries(limits)) {
    const value = form.get(column)?.trim() || null;
    if (value && (Array.from(value).length > limit || value.includes('\0'))) throw new Error('Invalid text');
    result[column] = value;
  }
  return result;
}

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const config = getAccountConfig();
  if (!config) return accountJson({ error: 'unavailable' }, 503);
  if (!sameAccountOrigin(request)) return accountJson({ error: 'unavailable' }, 403);
  const form = await accountForm(request);
  if (!form) return accountJson({ error: 'invalid-request' }, 400);
  const { action } = await context.params;
  try {
    const client = await createAccountServerClient();
    if (!client) return accountRedirect('/account', 'unavailable');
    switch (action) {
      case 'login': return await login(form, client);
      case 'register': return await register(form, config);
      case 'google-register': return await registerGoogle(form, config, client);
      case 'recover': return await recovery(form, config);
      case 'password': return await updatePassword(form, config);
      case 'google': return await google(form, config, client, false);
      case 'google-link': return await google(form, config, client, true);
    }
    const actor = await getAccountActor();
    if (action === 'signout' || action === 'signout-all') {
      const everywhere = action === 'signout-all';
      if (actor?.account) {
        const revoked = await actor.client.rpc('ce_revoke_sessions', { all_devices: everywhere });
        if (revoked.error) return accountRedirect('/account?section=security', 'session-revocation-failed');
      }
      return await logout(client, everywhere, actor?.user.id);
    }
    if (actor?.account?.state !== 'active') return accountRedirect('/account/login', 'request-failed');
    if (action === 'profile' && form.get('scope') === 'account') {
      const alias = form.get('display_name')?.trim();
      if (!alias || Array.from(alias).length > 60 || /[\u0000-\u001f\u007f]/u.test(alias)) {
        return accountRedirect('/account', 'request-failed');
      }
      const { error } = await actor.client.rpc('ce_save_display_name', { alias });
      return accountRedirect('/account', error ? 'request-failed' : 'saved');
    }
    if (action === 'profile' && form.get('scope') === 'tennis') {
      const fields = settings(form, choices, { rating: 32, goals: 300, improvement: 300 });
      const { error } = await actor.client.from('ce_profiles').upsert({ ...fields, account_id: actor.account.id });
      return accountRedirect('/account?section=tennis', error ? 'request-failed' : 'saved');
    }
    if (action === 'preferences') {
      const { error } = await actor.client.from('ce_preferences').upsert({ ...settings(form, rules), account_id: actor.account.id });
      return accountRedirect('/account?section=preferences', error ? 'request-failed' : 'saved');
    }
    if (action === 'clear-tennis') {
      const { error } = await actor.client.from('ce_profiles').delete().eq('account_id', actor.account.id);
      return accountRedirect('/account?section=privacy', error ? 'request-failed' : 'cleared');
    }
    return accountJson({ error: 'unavailable' }, 404);
  } catch {
    return accountRedirect('/account', 'request-failed');
  }
}

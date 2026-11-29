import 'server-only';
import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAccountConfig } from './config';
import { freshPassword, getAccountActor, getAccountAdmin } from './session';
import { fixtureMailConfigured, isFixtureEmail, sendFixtureMail } from './fixtureMail';

type Actor = NonNullable<Awaited<ReturnType<typeof getAccountActor>>>;
type Row = Record<string, unknown>;
type DeletionState = 'code' | 'verified' | 'archive_ready' | 'queued';
export interface DeletionView { id: string; state: DeletionState; canResend: boolean }

const bucket = 'ce-account-exports';
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const exportLimit = 16 * 1024 * 1024;
const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export function deletionAvailable(): boolean {
  const config = getAccountConfig();
  return Boolean(config?.fixtureEnabled && fixtureMailConfigured()
    && getAccountAdmin() && /^[0-9a-f]{64}$/i.test(process.env.COURTEDGE_DELETION_KEY ?? ''));
}

function digest(...parts: string[]): string {
  const key = process.env.COURTEDGE_DELETION_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) throw new Error('Deletion unavailable');
  return createHmac('sha256', Buffer.from(key, 'hex')).update(JSON.stringify(parts)).digest('hex');
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function transition(actor: Actor, action: string, request: string | null, value: string | null = null): Promise<Row | null> {
  const email = actor.user.email;
  const admin = getAccountAdmin();
  if (!admin || !deletionAvailable() || actor.account?.state !== 'active' || !email || !isFixtureEmail(email)) return null;
  const { data, error } = await admin.rpc('ce_privacy_transition', {
    p_action: action, p_owner: actor.user.id, p_session: actor.sessionId, p_email: email,
    p_request: request, p_binding: digest('email', actor.user.id, email.toLowerCase()), p_value: value,
  });
  if (error) throw new Error('Deletion unavailable');
  return isRow(data) ? data : null;
}

export async function getDeletionView(actor: Actor): Promise<DeletionView | undefined> {
  const result = await transition(actor, 'view', null);
  if (!result || typeof result.id !== 'string' || !['code','verified','archive_ready','queued'].includes(String(result.state))) return;
  return { id: result.id, state: result.state as DeletionState, canResend: result.canResend === true };
}

/** Only export documented portable scalar fields. Exclude embedded undo state and identifiers of people. */
const columns = {
  match: ['id','date','surface','format','status','winner','completionReason','firstServer','tiebreakProcedure','thirdSetFormat','scoringFormat','targetGames'],
  sets: ['id','matchId','setNumber','playerGames','opponentGames','tiebreak','winner'],
  games: ['id','setId','matchId','gameNumber','server','winner','isTiebreak','isMatchTiebreak','tiebreakTargetPoints'],
  points: ['id','matchId','gameId','pointNumber','server','winner','classification','shotType','note','flags','isCritical','timestamp'],
  notes: ['id','matchId','scope','scopeRefId','text','createdAt'],
};

function portable(row: unknown, fields: string[]): Row {
  if (!isRow(row)) throw new Error('Unreadable tennis record');
  const result: Row = {};
  for (const field of fields) {
    const value = row[field];
    if (['string','number','boolean'].includes(typeof value)) result[field] = value;
  }
  return result;
}

function exportMatch(row: unknown): Row {
  if (!isRow(row) || !isRow(row.snapshot)) throw new Error('Unreadable tennis record');
  const snapshot = row.snapshot;
  const rows = (kind: 'sets'|'games'|'points'|'notes') => {
    const list = snapshot[kind];
    if (!Array.isArray(list)) throw new Error('Unreadable tennis record');
    return list.map(record => portable(record, columns[kind]));
  };
  const points = rows('points');
  const won = points.filter(point => point.winner === 'PLAYER').length;
  const recorded = points.filter(point => point.winner === 'PLAYER' || point.winner === 'OPPONENT').length;
  return { match: portable(snapshot.match, columns.match), sets: rows('sets'), games: rows('games'), points, notes: rows('notes'),
    statistics: { loggedPoints: recorded, playerPointsWon: won, playerPointsWonPercent: recorded ? (100 * won / recorded) : null } };
}

async function archive(actor: Actor): Promise<string> {
  // The SQL snapshot runs under one database snapshot. Concurrent scoring never produces a torn graph.
  const { data, error } = await actor.client.rpc('ce_export_matches');
  if (error || !Array.isArray(data)) throw new Error('Export unavailable');
  const body = JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), matches: data.map(exportMatch) });
  if (Buffer.byteLength(body) > exportLimit) throw new Error('Export size limit');
  return body;
}

export async function accountExport(): Promise<Response> {
  try {
    const actor = await getAccountActor();
    if (actor?.account?.state !== 'active') return new Response('Sign in to export your records.', { status: 401, headers: privateHeaders });
    return attachment(await archive(actor));
  } catch {
    return new Response('Export unavailable. No partial archive was returned.', { status: 503, headers: privateHeaders });
  }
}

function attachment(body: BodyInit): Response {
  return new Response(body, { headers: { ...privateHeaders, 'Content-Type': 'application/json',
    'Content-Disposition': 'attachment; filename="courtedge-tennis.json"' } });
}

async function freshOAuth(actor: Actor): Promise<boolean> {
  const result = await actor.client.auth.getClaims();
  const claims = result.data?.claims;
  if (result.error || !claims || claims.sub !== actor.user.id || claims.session_id !== actor.sessionId || !Array.isArray(claims.amr)) return false;
  const now = Math.floor(Date.now() / 1000);
  return claims.amr.some(entry => isRow(entry) && entry.method === 'oauth'
    && typeof entry.timestamp === 'number' && entry.timestamp <= now && entry.timestamp >= now - 300);
}

function challenge(actor: Actor, request: string, value: string): string {
  return digest('deletion', actor.user.id, actor.sessionId, request, actor.user.email!.toLowerCase(), value);
}

async function sendCode(actor: Actor, request: string, action: 'start'|'resend'): Promise<string> {
  const code = randomInt(0, 100_000_000).toString().padStart(8, '0');
  const hash = challenge(actor, request, code);
  if (!await transition(actor, action, request, hash)) return 'request-failed';
  const sent = await sendFixtureMail(actor.user.email!, 'CourtEdge account deletion code',
    'Use this code in the same signed-in browser within ten minutes: ' + code);
  if (!sent) await transition(actor, 'failed_mail', request, hash);
  return sent ? 'code-sent' : 'request-failed';
}

function objectPath(owner: string, id: string): string { return owner + '/' + id + '.json'; }

async function sendArchive(actor: Actor, id: string, admin: SupabaseClient): Promise<string> {
  if (!await transition(actor, 'reserve_archive', id)) return 'request-failed';
  const bytes = await archive(actor);
  const token = randomBytes(32).toString('base64url');
  const hash = digest('download', actor.user.id, actor.sessionId, id, token);
  const { error } = await admin.storage.from(bucket).upload(objectPath(actor.user.id, id), bytes, {
    contentType: 'application/json', cacheControl: '0', upsert: true,
  });
  if (error || !await transition(actor, 'archive_ready', id, hash)) return 'request-failed';
  const link = new URL('/api/account/privacy/download', getAccountConfig()!.appOrigin);
  link.hash = id + '.' + token;
  const sent = await sendFixtureMail(actor.user.email!, 'Your CourtEdge tennis archive',
    'Open this one-use link in the same signed-in browser within 15 minutes. Save the file before final deletion.\n' + link.href);
  if (!sent) await transition(actor, 'archive_failed', id, hash);
  return sent ? 'archive-sent' : 'request-failed';
}

export async function privacyAction(actor: Actor, action: string, form: URLSearchParams): Promise<string | Response> {
  const admin = getAccountAdmin();
  if (!admin || !deletionAvailable() || actor.account?.state !== 'active' || !actor.user.email || !isFixtureEmail(actor.user.email)) return 'unavailable';
  if (action === 'export-email' || action === 'export-download') {
    const issue = action === 'export-email';
    const id = issue ? randomUUID() : form.get('request_id') ?? '';
    const token = issue ? randomBytes(32).toString('base64url') : form.get('token') ?? '';
    if (!idPattern.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(token)) return 'request-failed';
    const body = issue ? null : await archive(actor);
    const { data, error } = await admin.rpc('ce_export_link', {
      p_owner: actor.user.id, p_session: actor.sessionId, p_id: id,
      p_digest: digest('standalone-export', actor.user.id, actor.sessionId, id, token), p_issue: issue,
    });
    if (error || data !== true) return 'request-failed';
    if (body !== null) return attachment(body);
    const link = new URL('/api/account/privacy/export-download', getAccountConfig()!.appOrigin);
    link.hash = id + '.' + token;
    return await sendFixtureMail(actor.user.email, 'Download your CourtEdge tennis history',
      'Open this one-use link in the same signed-in browser within 15 minutes. The file contains your current tennis history.\n' + link.href)
      ? 'export-sent' : 'delivery-failed';
  }
  if (action === 'delete-start') {
    const password = form.get('password') ?? '';
    if (password.length > 256 || !(password ? await freshPassword(actor, password) : await freshOAuth(actor))) return 'reauthenticate';
    return sendCode(actor, randomUUID(), 'start');
  }
  const id = form.get('request_id') ?? '';
  if (!idPattern.test(id)) return 'request-failed';
  if (action === 'delete-resend') return sendCode(actor, id, 'resend');
  if (action === 'delete-code') {
    const value = form.get('code') ?? '';
    if (!/^\d{8}$/.test(value)) return 'invalid-code';
    return await transition(actor, 'verify', id, challenge(actor, id, value)) ? 'code-verified' : 'invalid-code';
  }
  if (action === 'download') {
    const token = form.get('token') ?? '';
    if (!/^[\w-]{43}$/.test(token)) return 'request-failed';
    // Fetch before consuming, to preserve a usable link if Storage is down. Release only after the atomic claim.
    const { data, error } = await admin.storage.from(bucket).download(objectPath(actor.user.id, id));
    if (error || !data || !await transition(actor, 'download', id, digest('download', actor.user.id, actor.sessionId, id, token))) return 'request-failed';
    return attachment(data);
  }
  if (action !== 'delete-confirm') return 'request-failed';
  const choice = form.get('export');
  if (choice === 'prepare') return sendArchive(actor, id, admin);
  if (form.get('confirm') !== 'delete' || (choice !== 'skip' && choice !== 'ready')) return 'request-failed';
  const result = await transition(actor, 'confirm', id, choice);
  if (!result) return 'request-failed';
  await processPrivacyJob(id).catch(() => false); // Durable queue retains the next required effect after failure.
  return 'deletion-confirmed';
}

export async function processPrivacyJob(id: string | null = null): Promise<boolean> {
  const admin = getAccountAdmin();
  if (!admin || !deletionAvailable()) return false;
  const lease = randomUUID();
  const call = async (action: string, request: string | null) => {
    const result = await admin.rpc('ce_privacy_work', { p_action: action, p_lease: lease, p_id: request });
    if (result.error) throw new Error('Privacy worker unavailable');
    return result.data;
  };
  const job = await call('claim', id);
  if (!isRow(job) || typeof job.id !== 'string' || typeof job.owner !== 'string' || !idPattern.test(job.id) || !idPattern.test(job.owner)) return false;
  if (job.archive === true) {
    const removed = await admin.storage.from(bucket).remove([objectPath(job.owner, job.id)]);
    if (removed.error) throw new Error('Archive cleanup pending');
  }
  if (job.state === 'queued') {
    await (await import('./billing')).eraseTestBilling(job.owner);
    const result = await admin.auth.admin.deleteUser(job.owner);
    if (result.error && result.error.code !== 'user_not_found') throw new Error('Account deletion pending');
    if (!await call('erased', job.id)) throw new Error('Account deletion pending');
  }
  if (job.state === 'notify' || job.state === 'queued') {
    if (typeof job.recipient !== 'string' || !await sendFixtureMail(job.recipient, 'CourtEdge account deleted',
      'Your CourtEdge development account and its active tennis records were deleted.')) throw new Error('Confirmation pending');
  }
  return Boolean(await call('done', job.id));
}

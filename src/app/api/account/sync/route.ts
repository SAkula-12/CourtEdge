import { boundedBody, accountJson, sameAccountOrigin } from '@/lib/account/http';
import { getAccountActor, getAccountAdmin } from '@/lib/account/session';
import { isCloudSnapshot, isRemoteMatch, isUuid } from '@/lib/account-cache/graph';

async function activeActor(request: Request) {
  const expected = request.headers.get('X-CourtEdge-Account');
  if (!isUuid(expected)) return null;
  const actor = await getAccountActor();
  return actor?.account?.id === expected && actor.user.id === expected &&
    actor.account.state === 'active' && actor.account.age_category === 'adult' ? actor : null;
}

export async function GET(request: Request) {
  try {
    const actor = await activeActor(request);
    if (!actor) return accountJson({}, 403);
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor !== null && !isUuid(cursor)) return accountJson({}, 400);
    const pageSize = 3;
    const { data, error } = await actor.client.rpc('ce_sync_page', { after_id: cursor, page_size: pageSize });
    if (error || !Array.isArray(data) || !data.every(isRemoteMatch)) return accountJson({}, 503);
    return accountJson({ matches: data, nextCursor: data.length === pageSize ? data[data.length - 1].matchId : null });
  } catch {
    return accountJson({}, 503);
  }
}

export async function PUT(request: Request) {
  if (!sameAccountOrigin(request)) return accountJson({}, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return accountJson({}, 415);
  try {
    const actor = await activeActor(request);
    if (!actor) return accountJson({}, 403);
    const raw = await boundedBody(request, 786432);
    if (raw === null) return accountJson({}, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return accountJson({}, 400); }
    if (!body || typeof body !== 'object' || !Number.isSafeInteger(body.expectedRevision) ||
        body.expectedRevision < 0 || body.expectedRevision >= 2147483647 || !isUuid(body.operationId) ||
        !isUuid(body.matchId) || !isCloudSnapshot(body.snapshot, body.matchId)) return accountJson({}, 400);
    const admin = getAccountAdmin();
    if (!admin) return accountJson({}, 503);
    const { data, error } = await admin.rpc('ce_sync_write', {
      subject: actor.user.id, session_key: actor.sessionId, match_key: body.matchId,
      expected_revision: body.expectedRevision, operation: body.operationId, snapshot: body.snapshot,
    });
    if (error) return accountJson({}, error.code === '42501' ? 403 : error.code === '22023' ? 400 : 503);
    return data === null ? accountJson({}, 409) : accountJson({ revision: data });
  } catch {
    return accountJson({}, 503);
  }
}

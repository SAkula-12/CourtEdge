import { timingSafeEqual } from 'node:crypto';
import { getAccountActor, getAccountAdmin } from '@/lib/account/session';
import { getAccountConfig } from '@/lib/account/config';
import { authorizeCacheCleanup } from '@/lib/account/cleanup';
import { accountExport, privacyAction, processPrivacyJob } from '@/lib/account/lifecycle';

const headers = { 'Cache-Control': 'private, no-store, max-age=0', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
type Context = { params: Promise<{ action: string }> };

export async function GET(_request: Request, context: Context): Promise<Response> {
  const { action } = await context.params;
  if (action === 'export') return accountExport();
  if (action !== 'download' && action !== 'export-download') return new Response(null, { status: 404, headers });
  // The secret stays in the fragment until the customer presses download. Ordinary mail scanners
  // can follow GET without consuming it or receiving the archive.
  return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Download tennis history | CourtEdge</title>
    <main><h1>Download tennis history</h1><p>Use the browser where you requested this archive. The link expires after 15 minutes.</p>
    <form method="post"><input type="hidden" name="request_id"><input type="hidden" name="token"><button disabled>Download JSON archive</button></form>
    <p role="status"></p></main><script>
    const match = /^#([a-f0-9-]{36})\\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
    history.replaceState(null, '', location.pathname);
    if(match){ const f=document.forms[0];f.elements.request_id.value=match[1];f.elements.token.value=match[2];f.querySelector('button').disabled=false; }
    else document.querySelector('[role="status"]').textContent='Open the complete link from the fixture inbox.';
    </script></html>`, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

async function smallForm(request: Request): Promise<URLSearchParams | null> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded'
      || Number(request.headers.get('content-length') ?? 0) > 4096) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 4096) { await reader.cancel(); return null; }
    parts.push(value);
  }
  return new URLSearchParams(Buffer.concat(parts).toString('utf8'));
}

export async function POST(request: Request, context: Context): Promise<Response> {
  const { action } = await context.params;
  const config = getAccountConfig();
  if (!config?.fixtureEnabled) return new Response(null, { status: 503, headers });
  if (action === 'worker') {
    const key = process.env.COURTEDGE_PRIVACY_WORKER_KEY ?? '';
    const supplied = request.headers.get('authorization')?.replace(/^Bearer /,'') ?? '';
    if (!/^[a-f0-9]{64}$/i.test(key) || !/^[a-f0-9]{64}$/i.test(supplied)
        || !timingSafeEqual(Buffer.from(supplied,'hex'), Buffer.from(key,'hex'))) return new Response(null, { status: 403, headers });
    try {
      const pruned = await getAccountAdmin()?.rpc('ce_prune_account_requests');
      if (!pruned || pruned.error) return new Response(null, { status: 503, headers });
      return Response.json({ processed: await processPrivacyJob() }, { headers });
    }
    catch { return new Response(null, { status: 503, headers }); }
  }
  if (request.headers.get('origin') !== config.appOrigin) return new Response(null, { status: 403, headers });
  if (!['delete-start','delete-code','delete-resend','delete-confirm','download','export-email','export-download'].includes(action)) return new Response(null, { status: 404, headers });
  const accountPage = new URL('/account', config.appOrigin);
  accountPage.searchParams.set('section', 'privacy');
  try {
    const form = await smallForm(request);
    if (!form) return new Response(null, { status: 400, headers });
    const actor = await getAccountActor();
    if (actor?.account?.state !== 'active') return new Response('Sign in and reopen the request.', { status: 401, headers });
    const result = await privacyAction(actor, action, form);
    if (typeof result !== 'string') return result;
    if (result === 'deletion-confirmed') {
      await authorizeCacheCleanup(actor.user.id, 'deleted');
      return new Response(null, { status: 303, headers: { ...headers, Location: new URL('/account/court/cleanup', config.appOrigin).href } });
    }
    accountPage.searchParams.set('status', result);
  } catch {
    accountPage.searchParams.set('status','request-failed');
  }
  return new Response(null, { status: 303, headers: { ...headers, Location: accountPage.href } });
}

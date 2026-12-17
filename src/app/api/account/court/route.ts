import { createHmac } from 'node:crypto';
import { hexKey } from '@/lib/account/config';
import { accountJson, sameAccountOrigin } from '@/lib/account/http';
import { getAccountActor, getAccountAdmin } from '@/lib/account/session';

export async function GET(request: Request) {
  if (!sameAccountOrigin(request) && request.headers.get('origin')) {
    return accountJson({ authenticated: false }, 403);
  }
  if (!getAccountAdmin()) return accountJson({ authenticated: false });
  try {
    const actor = await getAccountActor();
    const account = actor?.account;
    const authenticated = Boolean(account && account.id === actor.user.id && account.state === 'active');
    return accountJson({ authenticated });
  } catch {
    return accountJson({ authenticated: false });
  }
}

// Release only the current identity's derived key into a verified private document.
// Neither the server secret nor the derived key is persisted by the browser.
export async function POST(request: Request) {
  if (!sameAccountOrigin(request)) return accountJson({}, 403);
  const secret = hexKey(process.env.COURTEDGE_CACHE_KEY);
  if (!secret || !getAccountAdmin()) return accountJson({}, 503);
  try {
    const actor = await getAccountActor();
    const account = actor?.account;
    if (!account || account.id !== actor.user.id || account.state !== 'active') {
      return accountJson({}, 403);
    }
    const key = createHmac('sha256', secret).update('court-cache-v1:' + account.id).digest('base64url');
    return accountJson({ accountId: account.id, key });
  } catch {
    return accountJson({}, 503);
  }
}

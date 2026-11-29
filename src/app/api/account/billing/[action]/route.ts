import { accountForm, accountJson, accountRedirect, boundedBody, providerNavigation, sameAccountOrigin } from '@/lib/account/http';
import { billingSession, billingWebhook } from '@/lib/account/billing';
import { getAccountActor } from '@/lib/account/session';

export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action === 'webhook') {
    const raw = await boundedBody(request, 256_000);
    const signature = request.headers.get('stripe-signature');
    if (raw === null || !signature) return accountJson({ error: 'invalid-event' }, 400);
    try {
      return await billingWebhook(raw, signature) ? accountJson({ received: true }) : accountJson({ error: 'invalid-event' }, 400);
    } catch {
      return accountJson({ error: 'reconciliation-pending' }, 503);
    }
  }
  if (action !== 'checkout' && action !== 'portal') return accountJson({ error: 'unavailable' }, 404);
  if (!sameAccountOrigin(request)) return accountJson({ error: 'unavailable' }, 403);
  const form = await accountForm(request);
  if (!form) return accountJson({ error: 'invalid-request' }, 400);
  try {
    const actor = await getAccountActor();
    if (!actor || actor.account?.state !== 'active') return accountRedirect('/account/login', 'request-failed');
    const destination = await billingSession(actor, action, form.get('price_id'));
    return providerNavigation(destination);
  } catch {
    return accountRedirect('/account?section=membership', 'billing-failed');
  }
}

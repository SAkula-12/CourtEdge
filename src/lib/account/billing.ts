import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getAccountConfig } from './config';
import { isFixtureEmail } from './fixtureMail';
import { getAccountAdmin, type AccountActor } from './session';

const priceId = /^price_[A-Za-z0-9]+$/;
const customerId = /^cus_[A-Za-z0-9]+$/;
const subscriptionId = /^sub_[A-Za-z0-9]+$/;
const statuses = ['trialing','active','past_due','canceled','unpaid','paused','incomplete'];
type Config = NonNullable<ReturnType<typeof settings>>;
type Price = { id: string; livemode: boolean; active: boolean; currency: string; unit_amount: number; recurring?: { interval: string; interval_count: number; usage_type: string }; product?: { name?: string; active?: boolean; livemode?: boolean } };
type Subscription = { id: string; customer: string; livemode: boolean; status: string; cancel_at_period_end: boolean; cancel_at: number | null; items: { data: { price: Price; current_period_end: number }[] } };

function settings() {
  const account = getAccountConfig();
  const key = process.env.COURTEDGE_STRIPE_TEST_KEY ?? '';
  const webhook = process.env.COURTEDGE_STRIPE_WEBHOOK_KEY ?? '';
  const portal = process.env.COURTEDGE_STRIPE_TEST_PORTAL ?? '';
  const prices = [...new Set((process.env.COURTEDGE_STRIPE_TEST_PRICES ?? '').split(',').map(value => value.trim()))];
  if (!account?.fixtureEnabled || process.env.COURTEDGE_STRIPE_TEST_ENABLED !== 'true'
    || !/^(?:sk|rk)_test_[A-Za-z0-9]+$/.test(key) || !/^whsec_[A-Za-z0-9]+$/.test(webhook)
    || !/^bpc_[A-Za-z0-9]+$/.test(portal) || prices.length > 8 || !prices.every(id => priceId.test(id))) return null;
  return { key, webhook, portal, prices, origin: account.appOrigin };
}

async function stripe<T>(config: Config, path: string, params?: Record<string, string> | 'DELETE', operation?: string): Promise<T> {
  const response = await fetch(new URL('/v1/' + path, 'https://api.stripe.com'), {
    method: params === 'DELETE' ? 'DELETE' : params ? 'POST' : 'GET', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: 'Bearer ' + config.key, 'Stripe-Version': '2026-11-18.endive',
      ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(operation ? { 'Idempotency-Key': operation } : {}),
    },
    body: params && params !== 'DELETE' ? new URLSearchParams(params) : undefined,
  });
  if (!response.ok) throw new Error('Test billing unavailable');
  return response.json() as Promise<T>;
}

function eligible(actor: AccountActor): boolean {
  return actor.account?.state === 'active' && actor.account.age_category === 'adult' && Boolean(actor.user.email && isFixtureEmail(actor.user.email));
}

async function customer(actor: AccountActor, candidate?: string, lease?: string): Promise<string | null> {
  const admin = getAccountAdmin();
  if (!admin) throw new Error('Test billing unavailable');
  const { data, error } = await admin.rpc('ce_stripe_customer', { p_owner: actor.user.id, p_customer: candidate ?? null, p_lease: lease ?? null });
  if (error || (data !== null && (typeof data !== 'string' || !customerId.test(data)))) throw new Error('Test billing unavailable');
  return data;
}

async function createTestCustomer(config: Config, owner: string): Promise<string> {
  const created = await stripe<{ livemode: boolean; id: string }>(config, 'customers', {}, 'courtedge-test-customer-' + owner);
  if (created.livemode !== false || !customerId.test(created.id)) throw new Error('Unexpected billing customer');
  return created.id;
}

async function plan(config: Config, id: string, available = true) {
  if (!config.prices.includes(id)) return null;
  const row = await stripe<Price>(config, 'prices/' + id + '?expand%5B%5D=product');
  const period = row.recurring;
  if (row.id !== id || row.livemode !== false || row.product?.livemode !== false || (available && (!row.active || !row.product.active))
    || row.currency !== 'usd' || !Number.isSafeInteger(row.unit_amount) || row.unit_amount < 0
    || period?.usage_type !== 'licensed' || !['day','week','month','year'].includes(period.interval)
    || !Number.isSafeInteger(period.interval_count) || period.interval_count < 1
    || !row.product.name || row.product.name.length > 80) return null;
  return { id, label: row.product.name, amount: row.unit_amount / 100, currency: row.currency, interval: period.interval, intervalCount: period.interval_count };
}

export async function billingView(actor: AccountActor) {
  const config = settings();
  if (!config || !eligible(actor)) return {};
  try {
    const [existing, plans] = await Promise.all([customer(actor), Promise.all(config.prices.map(id => plan(config, id)))]);
    return { billingEnabled: true, billingPlans: plans.filter(item => item !== null), hasBillingCustomer: existing !== null };
  } catch {
    return {};
  }
}

function hostedUrl(value: string, host: string): string {
  const url = new URL(value);
  if (url.origin !== 'https://' + host || url.username || url.password) throw new Error('Unexpected billing destination');
  return url.href;
}

export async function billingSession(actor: AccountActor, action: string, price: string | null) {
  const config = settings();
  if (!config || !eligible(actor)) throw new Error('Test billing unavailable');
  let id = await customer(actor);
  const settingsUrl = config.origin + '/account?section=membership';
  if (action === 'portal') {
    if (!id) throw new Error('No billing customer');
    const portal = await stripe<{ livemode: boolean; url: string; customer: string }>(config, 'billing_portal/sessions', {
      customer: id, configuration: config.portal, return_url: settingsUrl + '&status=billing-returned',
    });
    if (portal.livemode !== false || portal.customer !== id) throw new Error('Unexpected portal');
    return hostedUrl(portal.url, 'billing.stripe.com');
  }
  if (action !== 'checkout' || !price || !await plan(config, price)) throw new Error('Unknown test price');
  const admin = getAccountAdmin();
  if (!admin) throw new Error('Test billing unavailable');
  const lease = randomUUID();
  const claim = await admin.rpc('ce_stripe_checkout_lease', { p_owner: actor.user.id, p_lease: lease, p_release: false });
  if (claim.error || claim.data !== true) throw new Error('Checkout already processing');
  try {
    id ??= await customer(actor, await createTestCustomer(config, actor.user.id), lease);
    if (!id || !await customer(actor)) throw new Error('Account unavailable');
    return await startCheckout(config, id, price, settingsUrl);
  } finally {
    await admin.rpc('ce_stripe_checkout_lease', { p_owner: actor.user.id, p_lease: lease, p_release: true });
  }
}

async function startCheckout(config: Config, id: string, price: string, settingsUrl: string) {
  type Checkout = { id: string; livemode: boolean; url: string; customer: string; mode: string; metadata?: { ce_price?: string } };
  const [subscriptions, open] = await Promise.all([
    listSubscriptions(config, id),
    stripe<{ data: Checkout[]; has_more: boolean }>(config, 'checkout/sessions?limit=10&status=open&customer=' + id),
  ]);
  if (subscriptions.some(row => row.status !== 'canceled' && row.status !== 'incomplete_expired')) throw new Error('Use the billing portal');
  if (open.has_more || open.data.some(row => row.livemode !== false || row.customer !== id || !/^cs_test_[A-Za-z0-9]+$/.test(row.id))) {
    throw new Error('Unexpected checkout');
  }
  const reusable = open.data.length === 1 && open.data[0].mode === 'subscription' && open.data[0].metadata?.ce_price === price;
  if (!reusable) {
    for (const row of open.data) await stripe(config, 'checkout/sessions/' + row.id + '/expire', {});
    // A previously open session may have completed while the replacement was being requested.
    if (open.data.length && (await listSubscriptions(config, id)).some(row => !['canceled','incomplete_expired'].includes(row.status))) {
      throw new Error('Use the billing portal');
    }
  }
  const session = reusable ? open.data[0] : await stripe<Checkout>(config, 'checkout/sessions', {
    mode: 'subscription', customer: id, 'line_items[0][price]': price, 'line_items[0][quantity]': '1',
    'metadata[ce_price]': price,
    success_url: settingsUrl + '&status=billing-returned', cancel_url: settingsUrl + '&status=billing-canceled',
  }, ['courtedge-test-checkout', id, price, open.data[0]?.id ?? Math.floor(Date.now() / 1_800_000)].join('-'));
  if (session.livemode !== false || session.customer !== id || !session.id.startsWith('cs_test_')) throw new Error('Unexpected checkout');
  return hostedUrl(session.url, 'checkout.stripe.com');
}

export async function eraseTestBilling(owner: string): Promise<void> {
  const admin = getAccountAdmin();
  const result = await admin?.rpc('ce_stripe_delete_customer', { p_owner: owner });
  if (!result || result.error) throw new Error('Billing deletion lookup pending');
  if (result.data === null || result.data.id === undefined) return;
  const config = settings();
  if (!config || result.data.busy) throw new Error('Billing deletion pending');
  if (result.data.id === null && result.data.retryable !== true) throw new Error('Billing provisioning requires reconciliation');
  const id = result.data.id ?? await createTestCustomer(config, owner);
  if (typeof id !== 'string' || !customerId.test(id)) throw new Error('Unexpected billing customer');
  const existing = await stripe<{ id: string; deleted?: boolean; livemode?: boolean }>(config, 'customers/' + id);
  if (existing.id !== id) throw new Error('Unexpected customer');
  if (existing.deleted === true) return;
  if (existing.livemode !== false) throw new Error('Unexpected customer');
  const open = await stripe<{ data: { id: string; customer: string; livemode: boolean }[]; has_more: boolean }>(config,
    'checkout/sessions?limit=100&status=open&customer=' + id);
  if (open.has_more || open.data.some(session => session.customer !== id || session.livemode !== false || !/^cs_test_[A-Za-z0-9]+$/.test(session.id))) throw new Error('Unexpected checkout');
  for (const session of open.data) await stripe(config, 'checkout/sessions/' + session.id + '/expire', {});
  // In Stripe test mode deleting the customer immediately cancels active subscriptions.
  const deleted = await stripe<{ id: string; deleted: boolean }>(config, 'customers/' + id, 'DELETE');
  if (deleted.id !== id || deleted.deleted !== true) throw new Error('Billing deletion pending');
}

async function listSubscriptions(config: Config, id: string) {
  const { data, has_more } = await stripe<{ data: Subscription[]; has_more: boolean }>(config, 'subscriptions?status=all&limit=100&customer=' + id);
  if (has_more || data.some(row => row.customer !== id || row.livemode !== false || !subscriptionId.test(row.id))) throw new Error('Unexpected subscriptions');
  return data;
}

async function reconcile(config: Config, id: string) {
  const admin = getAccountAdmin();
  if (!admin) throw new Error('Test billing unavailable');
  const started = new Date().toISOString();
  const rows = (await listSubscriptions(config, id)).filter(row => !['canceled','incomplete_expired'].includes(row.status));
  const current = rows.length === 1 ? rows[0] : null;
  const item = current?.items.data.length === 1 ? current.items.data[0] : null;
  const definition = item ? await plan(config, item.price.id, false) : null;
  const end = item && current ? Math.min(item.current_period_end ?? 0, current.cancel_at ?? Infinity) : 0;
  const status = current && statuses.includes(current.status) && definition ? current.status : 'incomplete';
  const { error } = await admin.rpc('ce_stripe_update', {
    p_customer: id, p_started: started, p_subscription: current?.id ?? null, p_status: status,
    p_label: definition?.label ?? null, p_renewal: end > 0 ? new Date(end * 1000).toISOString() : null,
    p_cancel: Boolean(current?.cancel_at_period_end || current?.cancel_at), p_feature: definition ? 'test-membership' : null, p_limit: null,
  });
  if (error) throw new Error('Billing reconciliation pending');
}

const events = new Set(['checkout.session.completed','customer.subscription.created','customer.subscription.updated',
  'customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.paid','invoice.payment_failed']);

export async function billingWebhook(raw: string, signature: string, now = Date.now()): Promise<boolean> {
  const config = settings();
  if (!config || signature.length > 1024) return false;
  const entries = signature.split(',');
  const timestamps = entries.filter(item => item.startsWith('t='));
  const timestamp = timestamps[0]?.slice(2) ?? '';
  if (timestamps.length !== 1 || !/^\d{1,12}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', config.webhook).update(timestamp + '.' + raw).digest();
  if (!entries.some(item => /^v1=[a-f0-9]{64}$/.test(item) && timingSafeEqual(expected, Buffer.from(item.slice(3), 'hex')))) return false;
  const event = JSON.parse(raw) as { livemode?: boolean; type?: string; data?: { object?: { customer?: string; livemode?: boolean } } } | null;
  if (event?.livemode !== false) return false;
  if (!event.type || !events.has(event.type)) return true;
  const object = event.data?.object;
  if (object?.livemode !== false || typeof object.customer !== 'string' || !customerId.test(object.customer)) return false;
  await reconcile(config, object.customer);
  return true;
}

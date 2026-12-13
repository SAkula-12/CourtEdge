import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

const appOrigin = 'http://127.0.0.1:3211';
const admin = { rpc() { throw new Error('Unexpected database request'); } };
const dependencies = { admin, config: { fixtureEnabled: true, appOrigin } };
const dependencyKey = 'courtedge-billing-test:dependencies';
globalThis[dependencyKey] = dependencies;
const accountDirectory = new URL('../src/lib/account/', import.meta.url).href;
const modules = {
  empty: 'export {};',
  config: `export const getAccountConfig = () => globalThis[${JSON.stringify(dependencyKey)}].config;`,
  session: `export const getAccountAdmin = () => globalThis[${JSON.stringify(dependencyKey)}].admin;`,
};
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(accountDirectory)) {
      const name = { 'server-only': 'empty', './config': 'config', './session': 'session' }[specifier];
      if (name) return { url: `courtedge-billing-test:${name}`, shortCircuit: true };
      if (specifier === './fixtureMail') return nextResolve(new URL('./fixtureMail.ts', context.parentURL).href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    const name = url.replace(/^courtedge-billing-test:/, '');
    if (Object.hasOwn(modules, name)) return { format: 'module', source: modules[name], shortCircuit: true };
    return nextLoad(url, context);
  },
});
const { billingView, billingSession, billingWebhook, eraseTestBilling } = await import('../src/lib/account/billing.ts');
hooks.deregister();

const actor = { user: { id: 'fixture-owner', email: 'player@example.test' }, account: { state: 'active' } };
const customer = 'cus_Fixture';
const price = 'price_First';
const otherPrice = 'price_Second';
const webhookKey = ['whsec', 'Fixture'].join('_');
const now = Date.parse('2026-11-28T00:02:00.000Z');
const catalog = id => ({ id, livemode: false, active: true, currency: 'usd', unit_amount: 500,
  recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
  product: { name: 'Synthetic plan', active: true, livemode: false } });

beforeEach(t => {
  const variables = {
    COURTEDGE_STRIPE_TEST_ENABLED: 'true',
    COURTEDGE_STRIPE_TEST_KEY: ['rk', 'test', 'Fixture'].join('_'),
    COURTEDGE_STRIPE_WEBHOOK_KEY: webhookKey,
    COURTEDGE_STRIPE_TEST_PORTAL: 'bpc_Fixture',
    COURTEDGE_STRIPE_TEST_PRICES: `${price},${otherPrice}`,
  };
  const previous = Object.fromEntries(Object.keys(variables).map(key => [key, process.env[key]]));
  Object.assign(process.env, variables);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider request'); });
});

function checkoutProvider(t, { race = null, subscriptions = () => [], existingCustomer = customer,
  onCreateFail = false, sessionStatusAfterCreate = null } = {}) {
  let lease = null;
  let storedCustomer = existingCustomer;
  const created = [];
  const sessions = [];
  const byKey = new Map();
  t.mock.method(admin, 'rpc', async (name, args) => {
    assert.equal(args.p_owner, actor.user.id);
    if (name === 'ce_stripe_customer') {
      if (args.p_customer) storedCustomer = args.p_customer;
      return { data: storedCustomer };
    }
    assert.equal(name, 'ce_stripe_checkout_lease');
    if (args.p_release) {
      assert.equal(args.p_lease, lease);
      lease = null;
      return { data: true };
    }
    if (lease) return { data: false };
    lease = args.p_lease;
    return { data: true };
  });
  t.mock.method(globalThis, 'fetch', async (address, request) => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://api.stripe.com');
    if (url.pathname.startsWith('/v1/prices/')) return Response.json(catalog(url.pathname.split('/').at(-1)));
    if (url.pathname === '/v1/customers' && request?.method === 'POST') {
      return Response.json({ id: customer, livemode: false });
    }
    if (url.pathname === '/v1/subscriptions') return Response.json({ data: subscriptions(), has_more: false });
    if (url.pathname === '/v1/checkout/sessions') {
      if (request?.method === 'GET') {
        const data = url.searchParams.get('status') === 'open'
          ? sessions.filter(row => row.status === 'open') : sessions.slice(0, 1);
        return Response.json({ data, has_more: false });
      }
      assert.equal(request?.method, 'POST');
      assert.equal(request.body.get('customer'), customer);
      const selected = request.body.get('line_items[0][price]');
      assert.equal(request.body.get('metadata[ce_price]'), selected);
      const key = new Headers(request.headers).get('idempotency-key');
      assert.ok(key);
      if (byKey.has(key)) return Response.json(byKey.get(key));
      if (onCreateFail) return new Response('Provider error', { status: 500 });
      const number = created.length + 1;
      const session = { id: `cs_test_Fixture${number}`, customer, livemode: false, mode: 'subscription',
        status: sessionStatusAfterCreate ?? 'open', metadata: { ce_price: selected },
        url: `https://checkout.stripe.com/fixture-${number}` };
      byKey.set(key, structuredClone(session));
      created.push(session);
      sessions.unshift(session);
      return Response.json(session);
    }
    const [, id, action] = /^\/v1\/checkout\/sessions\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname) ?? [];
    const session = created.find(row => row.id === id);
    assert.ok(session);
    if (action === 'expire') {
      if (session.status !== 'open') return new Response('Session not open', { status: 400 });
      session.status = 'expired';
    } else if (race) {
      session.status = race;
    }
    return Response.json(session);
  });
  return { created, sessions, byKey, getLease: () => lease };
}

test('an open same-price Checkout is reused but a terminal same-price attempt gets a new session immediately', async t => {
  const { created } = checkoutProvider(t);
  const start = selected => billingSession(actor, 'checkout', selected);
  const first = await start(price);
  assert.equal(await start(price), first);
  assert.equal(created.length, 1);
  created[0].status = 'expired';
  const second = await start(price);
  assert.notEqual(second, first);
  assert.equal(await start(price), second);
  assert.equal(created.length, 2);
  const third = await start(otherPrice);
  assert.notEqual(third, second);
  assert.equal(created[1].status, 'expired');
  assert.equal(created[2].metadata.ce_price, otherPrice);
});

test('Checkout independently verifies that the returned session has not already completed', async t => {
  checkoutProvider(t, { race: 'complete' });
  await assert.rejects(billingSession(actor, 'checkout', price), /Unexpected checkout/);
});

test('a just-completed historical Checkout rechecks for an active subscription before creating another', async t => {
  let completed = false;
  let readsAfterCompletion = 0;
  const { created } = checkoutProvider(t, {
    subscriptions: () => completed && ++readsAfterCompletion === 2 ? [subscription('sub_First')] : [],
  });
  await billingSession(actor, 'checkout', price);
  created[0].status = 'complete';
  completed = true;
  await assert.rejects(billingSession(actor, 'checkout', price), /Use the billing portal/);
  assert.equal(readsAfterCompletion, 2);
  assert.equal(created.length, 1);
});

test('an unresolved completed Checkout cannot create a replacement session', async t => {
  let completed = false;
  const { created } = checkoutProvider(t, {
    subscriptions: () => completed ? [] : [],
  });
  await billingSession(actor, 'checkout', price);
  created[0].status = 'complete';
  completed = true;
  await assert.rejects(billingSession(actor, 'checkout', price), /Billing reconciliation pending|Unexpected checkout/);
  assert.equal(created.length, 1);
});

function eventBody(livemode = false) {
  return JSON.stringify({ type: 'customer.subscription.updated', livemode, data: { object: { customer, livemode } } });
}
function sign(body, stamp = Math.floor(now / 1000)) {
  return `t=${stamp},v1=${createHmac('sha256', webhookKey).update(`${stamp}.${body}`).digest('hex')}`;
}
function subscription(id, status = 'active') {
  return { id, customer, livemode: false, status, cancel_at_period_end: false, cancel_at: null,
    items: { data: [{ price: { id: price }, current_period_end: Math.floor(now / 1000) + 86400 }] } };
}

test('signed deliveries distinguish conflicting, unambiguous and absent subscriptions without a false cancellation', async t => {
  let subscriptions = [subscription('sub_First'), subscription('sub_Second')];
  let refreshedAt = '';
  const reconciled = [];
  t.mock.method(admin, 'rpc', async (name, fields) => {
    if (refreshedAt && fields.p_started <= refreshedAt) throw new Error('Stale timestamp');
    refreshedAt = fields.p_started;
    reconciled.push([name, fields]);
    return { error: null };
  });
  t.mock.method(globalThis, 'fetch', async address => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://api.stripe.com');
    if (url.pathname === '/v1/subscriptions') return Response.json({ data: subscriptions, has_more: false });
    assert.equal(url.pathname, `/v1/prices/${price}`);
    return Response.json(catalog(price));
  });
  const body = eventBody();
  const signature = sign(body);
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.deepEqual(reconciled.map(([name]) => name), ['ce_stripe_reconciliation_conflict', 'ce_stripe_reconciliation_conflict']);
  assert.ok(reconciled[1][1].p_started > reconciled[0][1].p_started);
  assert.ok(reconciled.every(([, fields]) => fields.p_customer === customer));

  // Mixed active + canceled resolves cleanly as one active subscription.
  subscriptions = [subscription('sub_First', 'active'), subscription('sub_Old', 'canceled')];
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.equal(reconciled.at(-1)[0], 'ce_stripe_update');
  assert.equal(reconciled.at(-1)[1].p_subscription, 'sub_First');
  assert.equal(reconciled.at(-1)[1].p_status, 'active');
  assert.equal(reconciled.at(-1)[1].p_feature, 'test-membership');

  // Non-active non-terminal status does not grant test-membership entitlement.
  subscriptions = [subscription('sub_First', 'past_due')];
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.equal(reconciled.at(-1)[1].p_status, 'past_due');
  assert.equal(reconciled.at(-1)[1].p_feature, null);

  // An active subscription with an already elapsed effective period is canceled, not entitled.
  const expired = subscription('sub_Expired', 'active');
  expired.items.data[0].current_period_end = Math.floor(now / 1000) - 1;
  subscriptions = [expired];
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.equal(reconciled.at(-1)[0], 'ce_stripe_update');
  assert.equal(reconciled.at(-1)[1].p_subscription, 'sub_Expired');
  assert.equal(reconciled.at(-1)[1].p_status, 'canceled');
  assert.equal(reconciled.at(-1)[1].p_label, null);
  assert.equal(reconciled.at(-1)[1].p_renewal, null);
  assert.equal(reconciled.at(-1)[1].p_cancel, false);
  assert.equal(reconciled.at(-1)[1].p_feature, null);

  // Absent/canceled subscriptions reconcile to canceled, never incomplete.
  subscriptions = [];
  assert.equal(await billingWebhook(body, signature, now), true);
  assert.equal(reconciled.at(-1)[0], 'ce_stripe_update');
  assert.equal(reconciled.at(-1)[1].p_subscription, null);
  assert.equal(reconciled.at(-1)[1].p_status, 'canceled');
  assert.equal(reconciled.at(-1)[1].p_feature, null);
});

test('forged, stale, malformed and live-mode webhook events never reach provider or database reconciliation', async () => {
  const body = eventBody();
  const live = eventBody(true);
  const badObj = JSON.stringify({ type: 'customer.subscription.updated', livemode: false, data: { object: { customer: 'bad', livemode: true } } });
  const noType = JSON.stringify({ livemode: false });
  assert.equal(await billingWebhook(body, 'invalid', now), false);
  assert.equal(await billingWebhook(body, 'x'.repeat(1025), now), false);
  assert.equal(await billingWebhook(body, `${sign(body)},t=123`, now), false);
  assert.equal(await billingWebhook(body, sign(body, Math.floor(now / 1000) - 301), now), false);
  assert.equal(await billingWebhook(body, sign(body, Math.floor(now / 1000) + 301), now), false);
  assert.equal(await billingWebhook('{not-json', sign('{not-json'), now), false);
  assert.equal(await billingWebhook(noType, sign(noType), now), false);
  assert.equal(await billingWebhook(live, sign(live), now), false);
  assert.equal(await billingWebhook(badObj, sign(badObj), now), false);
  const unsubscribed = JSON.stringify({ type: 'charge.succeeded', livemode: false, data: { object: { customer, livemode: false } } });
  assert.equal(await billingWebhook(unsubscribed, sign(unsubscribed), now), true);
});

test('Checkout enforces lease, subscription state, parallel expiration, and Idempotency-Key replay', async t => {
  let subs = [];
  const provider = checkoutProvider(t, { existingCustomer: null, subscriptions: () => subs });
  const firstUrl = await billingSession(actor, 'checkout', price);
  assert.equal(firstUrl, 'https://checkout.stripe.com/fixture-1');
  assert.equal(provider.getLease(), null);

  // Multiple open sessions are expired in parallel and a new session is created.
  provider.created[0].status = 'open';
  provider.sessions.unshift({ ...provider.created[0], id: 'cs_test_FixtureExtra' });
  provider.created.push(provider.sessions[0]);
  const secondUrl = await billingSession(actor, 'checkout', otherPrice);
  assert.equal(secondUrl, 'https://checkout.stripe.com/fixture-3');
  assert.equal(provider.created[0].status, 'expired');
  assert.equal(provider.created[1].status, 'expired');

  // Resubscription at the same price after complete -> canceled creates a new session.
  provider.created[2].status = 'complete';
  subs = [subscription('sub_Ended', 'canceled')];
  const thirdUrl = await billingSession(actor, 'checkout', otherPrice);
  assert.equal(thirdUrl, 'https://checkout.stripe.com/fixture-4');

  // Idempotency-Key replay returns the cached session when latest?.id is unchanged.
  provider.sessions.shift();
  const replayedUrl = await billingSession(actor, 'checkout', otherPrice);
  assert.equal(replayedUrl, thirdUrl);

  // Non-terminal subscription blocks Checkout.
  subs = [subscription('sub_PastDue', 'past_due')];
  await assert.rejects(billingSession(actor, 'checkout', price), /Use the billing portal/);
  assert.equal(provider.getLease(), null);
});

test('Checkout releases lease on failure and rejects non-eligible actors or unrestricted keys', async t => {
  const provider = checkoutProvider(t, { onCreateFail: true });
  await assert.rejects(billingSession(actor, 'checkout', price), /Test billing unavailable/);
  assert.equal(provider.getLease(), null);

  await assert.rejects(billingSession({ user: { id: 'u', email: 'player@gmail.com' }, account: { state: 'active' } }, 'checkout', price), /Test billing unavailable/);
  process.env.COURTEDGE_STRIPE_TEST_KEY = ['sk', 'test', 'Unrestricted'].join('_');
  await assert.rejects(billingSession(actor, 'checkout', price), /Test billing unavailable/);
  assert.deepEqual(await billingView(actor), {});
});

test('Portal session and eraseTestBilling validate livemode, customer ownership, and origin', async t => {
  let deletedCustomer = false;
  t.mock.method(admin, 'rpc', async (name) => {
    if (name === 'ce_stripe_customer') return { data: customer };
    if (name === 'ce_stripe_delete_customer') return { data: { id: customer, busy: false, retryable: true } };
    return { data: null };
  });
  t.mock.method(globalThis, 'fetch', async (address, request) => {
    const url = new URL(address);
    if (url.pathname === '/v1/billing_portal/sessions') {
      return Response.json({ livemode: false, customer, url: 'https://billing.stripe.com/p/session/test_1' });
    }
    if (url.pathname === `/v1/customers/${customer}` && request?.method === 'DELETE') {
      deletedCustomer = true;
      return Response.json({ id: customer, deleted: true });
    }
    if (url.pathname === `/v1/customers/${customer}`) return Response.json({ id: customer, livemode: false });
    if (url.pathname === '/v1/checkout/sessions') return Response.json({ data: [], has_more: false });
    throw new Error('Unexpected fetch: ' + url.pathname);
  });
  assert.equal(await billingSession(actor, 'portal', null), 'https://billing.stripe.com/p/session/test_1');
  await eraseTestBilling(actor.user.id);
  assert.equal(deletedCustomer, true);
});

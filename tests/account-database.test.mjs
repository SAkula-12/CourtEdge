import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

// Exercise the migration files against PostgreSQL. Only the provider-owned tables,
// Supabase roles and PostgREST claim functions are supplied by this in-memory fixture.
const db = new PGlite();
const owner = randomUUID();
const other = randomUUID();
const session = randomUUID();
const otherSession = randomUUID();
const address = 'owner@example.test';
const firstCode = '1'.repeat(64);
const secondCode = '2'.repeat(64);
const emailBinding = '3'.repeat(64);

before(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users on delete cascade, not_after timestamptz);
    create table auth.identities (user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb);
    create table auth.mfa_amr_claims (session_id uuid references auth.sessions on delete cascade, authentication_method text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key, bucket_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select on storage.objects to authenticated;
    create policy preexisting_read on storage.objects for select to authenticated using (true);
  `);
  const directory = new URL('../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(name, directory), 'utf8'));
  }
});
beforeEach(async () => {
  await db.exec('begin');
  await db.query('insert into auth.users values ($1,$2,now()), ($3,$4,now())', [owner, address, other, 'other@example.test']);
  await db.query('insert into auth.sessions values ($1,$2,null), ($3,$4,null)', [session, owner, otherSession, other]);
  await db.query('insert into public.ce_accounts(id,admitted_email) select id,email from auth.users');
});
afterEach(async () => { await db.exec('rollback'); });
after(async () => { await db.close(); });

async function asAccount(id = owner, sessionId = session) {
  await db.exec('set local role authenticated');
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({sub: id, session_id: sessionId})]);
}
async function asServer() { await db.exec('set local role service_role'); }
async function scalar(sql, args = []) {
  const { rows } = await db.query(sql, args);
  assert.equal(rows.length, 1);
  return Object.values(rows[0])[0];
}
async function rejectsQuery(sql, args, code) {
  await db.exec('savepoint denied_operation');
  try { await assert.rejects(db.query(sql, args), {code}); }
  finally { await db.exec('rollback to savepoint denied_operation'); }
}
const denied = (sql, args = []) => rejectsQuery(sql, args, '42501');
function graph(id) {
  return {match: {id}, sets: [{id:'s', matchId:id}], games: [{id:'g', matchId:id, setId:'s'}],
    points: [{id:'p', matchId:id, gameId:'g', winner:'PLAYER'}], notes: [{id:'n', matchId:id, text:'Fixture'}]};
}
function write(subject, sessionId, id, expectedRevision, operation, snapshot) {
  return scalar('select public.ce_sync_write($1,$2,$3,$4,$5,$6)', [subject,sessionId,id,expectedRevision,operation,snapshot]);
}
function transition(action, id, value = null, actorSession = session) {
  return scalar('select public.ce_privacy_transition($1,$2,$3,$4,$5,$6,$7)', [action,owner,actorSession,address,id,emailBinding,value]);
}

test('authenticated owners can read and edit only their own profiles and safe membership columns', async () => {
  await asAccount();
  await db.query('insert into ce_profiles(account_id,backhand) values ($1,$2)', [owner,'Two hands']);
  await asAccount(other,otherSession);
  assert.deepEqual((await db.query('select * from ce_profiles')).rows, []);
  await denied('insert into ce_preferences(account_id) values ($1)', [owner]);
  await denied('select provider_customer_id from ce_memberships');
  await denied("insert into ce_entitlements values ($1,'fixture',now(),1)", [other]);
  await denied('select * from ce_private.invites');
  await denied('select public.ce_privacy_work($1,$2)', ['claim',randomUUID()]);
  await db.exec('set local role anon');
  await denied('select * from ce_my_account()');
});

test('account policies require a matching verified email, active account and current authorized session', async () => {
  const count = () => scalar('select count(*)::int from ce_my_account()');
  await asAccount();
  assert.equal(await count(), 1);
  for (const [reject, restore, id] of [
    ["update ce_accounts set state='suspended' where id=$1", "update ce_accounts set state='active' where id=$1",owner],
    ["update ce_accounts set admitted_email='different@example.test' where id=$1", "update ce_accounts set admitted_email='owner@example.test' where id=$1",owner],
    ['update auth.users set email_confirmed_at=null where id=$1','update auth.users set email_confirmed_at=now() where id=$1',owner],
    ["update auth.sessions set not_after=now()-interval '1 second' where id=$1",'update auth.sessions set not_after=null where id=$1',session],
  ]) {
    await db.exec('reset role'); await db.query(reject,[id]);
    await asAccount(); assert.equal(await count(),0);
    await db.exec('reset role'); await db.query(restore,[id]);
  }
  await asAccount(owner,otherSession); assert.equal(await count(),0);
  await asAccount(); await db.query('select ce_revoke_sessions(false)'); assert.equal(await count(),0);
  await db.exec('reset role');
  await db.query("update ce_private.revoked_sessions set revoked_at=now()-interval '2 days' where session_id=$1",[session]);
  await asAccount(); assert.equal(await count(),0);
});

test('invitation enrollment is address-bound, leased, single-use and blocked from account access until verification', async () => {
  const invited = randomUUID();
  const invitedSession = randomUUID();
  const inviteAddress = 'invited@example.test';
  const lease = randomUUID();
  const digest = 'a'.repeat(64);
  const marker = 'f'.repeat(64);
  await db.query('insert into auth.users values ($1,$2,null,$3)',[invited,inviteAddress,{ce_enrollment: marker}]);
  await db.query('insert into auth.sessions values ($1,$2,null)',[invitedSession,invited]);
  await db.query("insert into ce_private.invites(code_digest,email,expires_at) values ($1,$2,now()+interval '1 hour')",[digest,inviteAddress]);
  await asServer();
  const reserve = (email) => scalar('select ce_reserve_invite($1,$2,$3)',[digest,email,lease]);
  const finish = (id) => scalar('select ce_finish_invite($1,$2,$3)',[digest,lease,id]);
  assert.equal(await reserve(address),false);
  assert.equal(await reserve(inviteAddress),true);
  assert.equal(await reserve(inviteAddress),false);
  const unfinished = (claim, proof) => scalar('select ce_invite_unfinished($1,$2,$3)',[digest,claim,proof]);
  assert.equal(await unfinished(randomUUID(),marker),null);
  assert.equal(await unfinished(lease,firstCode),null);
  assert.equal(await unfinished(lease,marker),invited);
  assert.equal(await finish(owner),false);
  assert.equal(await finish(invited),true);
  assert.equal(await finish(invited),false);
  assert.equal(await scalar('select ce_retry_invite($1,$2)',[digest,inviteAddress]),invited);
  await asAccount(invited,invitedSession);
  assert.deepEqual((await db.query('select * from ce_my_account()')).rows,[]);
  await db.exec('reset role');
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[invited]);
  await asAccount(invited,invitedSession);
  assert.equal(await scalar('select id from ce_my_account()'),invited);
  const summary = (await db.query('select * from ce_my_account()')).rows[0];
  assert.deepEqual(Object.keys(summary).sort(), ['display_name', 'id', 'state']);
});

test('direct Google enrollment binds its purpose, trusted placeholder, verified identity and live OAuth session', async () => {
  const invited = randomUUID();
  const invitedSession = randomUUID();
  const email = 'google-pilot@example.test';
  const digest = 'b'.repeat(64);
  const passwordDigest = 'c'.repeat(64);
  const marker = 'd'.repeat(64);
  const initialLease = randomUUID();
  const finalLease = randomUUID();
  const reserve = (code, recipient, lease) => scalar('select ce_google_invite_reserve($1,$2,$3)', [code,recipient,lease]);
  const subject = (lease, proof) => scalar('select ce_google_invite_subject($1,$2,$3)', [digest,lease,proof]);
  const finish = (lease = finalLease, ownerId = invited, sessionId = invitedSession, proof = marker) =>
    scalar('select ce_google_invite_finish($1,$2,$3,$4,$5)', [digest,lease,proof,ownerId,sessionId]);

  await db.query(`insert into ce_private.invites(code_digest,email,purpose,expires_at)
    values ($1,$3,'google',now()+interval '1 hour'), ($2,$3,'password',now()+interval '1 hour')`,
    [digest,passwordDigest,email]);
  await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',
    [invited,email,{ce_google_enrollment:marker,ce_enrollment:marker}]);
  await db.query('insert into auth.sessions(id,user_id) values ($1,$2)', [invitedSession,invited]);
  await asAccount();
  await denied('select ce_google_invite_reserve($1,$2,$3)', [digest,email,initialLease]);
  await denied('select ce_google_invite_subject($1,$2,$3)', [digest,initialLease,marker]);
  await denied('select ce_google_invite_finish($1,$2,$3,$4,$5)', [digest,initialLease,marker,invited,invitedSession]);
  await asServer();
  assert.equal(await reserve(passwordDigest,email,initialLease),false);
  assert.equal(await reserve(digest,address,initialLease),false);
  assert.equal(await scalar('select ce_reserve_invite($1,$2,$3)', [digest,email,initialLease]),false);
  assert.equal(await reserve(digest,email,initialLease),true);
  assert.equal(await reserve(digest,email,finalLease),false);
  assert.equal(await subject(initialLease,marker),null);
  assert.equal(await scalar('select ce_invite_unfinished($1,$2,$3)', [digest,initialLease,marker]),null);
  assert.equal(await scalar('select ce_finish_invite($1,$2,$3)', [digest,initialLease,invited]),false);
  await db.exec('reset role');
  await db.query('update auth.users set raw_app_meta_data=$1 where id=$2', [{ce_google_enrollment:marker},invited]);
  await asServer(); assert.equal(await subject(initialLease,marker),invited);
  await db.exec('reset role');
  await db.query("update ce_private.invites set reserved_until=now()-interval '1 second' where code_digest=$1",[digest]);
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[invited]);
  await asServer();
  assert.equal(await subject(initialLease,marker),null);
  assert.equal(await reserve(digest,email,finalLease),true);
  assert.equal(await subject(finalLease,marker),invited);
  assert.equal(await subject(finalLease,firstCode),null);
  await asAccount(invited,invitedSession);
  assert.equal(await scalar('select count(*)::int from ce_my_account()'),0);
  await asServer(); assert.equal(await finish(),false);
  await db.exec('reset role');
  await db.query('insert into auth.identities values ($1,$2,$3)', [invited,'google',{email,email_verified:true}]);
  await asServer(); assert.equal(await finish(),false);
  await db.exec('reset role');
  await db.query('insert into auth.mfa_amr_claims values ($1,$2)', [invitedSession,'oauth']);
  for (const identity of [{email:address,email_verified:true},{email,email_verified:false}]) {
    await db.query('update auth.identities set identity_data=$1 where user_id=$2',[identity,invited]);
    await asServer(); assert.equal(await finish(),false);
    await db.exec('reset role');
  }
  await db.query('update auth.identities set identity_data=$1 where user_id=$2',[{email,email_verified:true},invited]);
  await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1",[invitedSession]);
  await asServer(); assert.equal(await finish(),false);
  await db.exec('reset role');
  await db.query('update auth.sessions set not_after=null where id=$1',[invitedSession]);
  await asServer();
  assert.equal(await finish(initialLease),false);
  assert.equal(await finish(finalLease,owner),false);
  assert.equal(await finish(finalLease,invited,otherSession),false);
  assert.equal(await finish(finalLease,invited,invitedSession,firstCode),false);
  assert.equal(await finish(),true);
  assert.equal(await finish(),false);
  assert.equal(await reserve(digest,email,randomUUID()),false);
  await asAccount(invited,invitedSession);
  assert.equal(await scalar('select id from ce_my_account()'),invited);
});

test('entitlements require a live membership, owner match and unexpired server grant', async () => {
  await db.query("insert into ce_memberships(account_id,status) values ($1,'active'),($2,'past_due')",[owner,other]);
  await db.query(`insert into ce_entitlements(account_id,feature,valid_until) values
    ($1,'active',now()+interval '1 day'),($1,'expired',now()-interval '1 day'),($2,'pastdue',now()+interval '1 day')`,[owner,other]);
  await asAccount();
  assert.deepEqual((await db.query('select feature from ce_entitlements')).rows,[{feature:'active'}]);
  await asAccount(other,otherSession);
  assert.deepEqual((await db.query('select feature from ce_entitlements')).rows,[]);
});

test('Stripe reconciliation does not grant entitlements to suspended or deleting accounts', async () => {
  const cases = [
    { account: owner, state: 'suspended', customer: 'cus_SuspendedFixture', subscription: 'sub_Suspended', status: 'active' },
    { account: other, state: 'deleting', customer: 'cus_DeletingFixture', subscription: 'sub_Deleting', status: 'trialing' },
  ];

  for (const fixture of cases) {
    await db.query('update public.ce_accounts set state=$2 where id=$1', [fixture.account, fixture.state]);
    await db.query('insert into ce_private.stripe_customers(account_id,customer_id) values ($1,$2)',
      [fixture.account, fixture.customer]);
  }

  await asServer();
  for (const fixture of cases) {
    await scalar(`select ce_stripe_update($1,$2,$3,$4,'Plus',now()+interval '1 day',false,'test-membership',null)`,
      [fixture.customer, new Date().toISOString(), fixture.subscription, fixture.status]);
    assert.deepEqual((await db.query(`select status,plan_label,renewal_at,cancel_at_period_end,
      provider_customer_id,provider_subscription_id from ce_memberships where account_id=$1`, [fixture.account])).rows,
      [{ status: 'reconciliation_required', plan_label: null, renewal_at: null, cancel_at_period_end: false,
        provider_customer_id: fixture.customer, provider_subscription_id: fixture.subscription }]);
    assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [fixture.account]), 0);
  }
});

test('non-active account transitions revoke entitlements and require provider reconciliation before reactivation', async () => {
  const cases = [
    { account: owner, state: 'suspended', status: 'active', customer: 'cus_SuspendedLifecycle', subscription: 'sub_SuspendedLifecycle' },
    { account: other, state: 'deleting', status: 'trialing', customer: 'cus_DeletingLifecycle', subscription: 'sub_DeletingLifecycle' },
  ];

  for (const fixture of cases) {
    await db.query('insert into ce_private.stripe_customers(account_id,customer_id) values ($1,$2)',
      [fixture.account, fixture.customer]);
  }

  await asServer();
  for (const fixture of cases) {
    await scalar(`select ce_stripe_update($1,$2,$3,$4,'Plus',now()+interval '1 day',true,'test-membership',null)`,
      [fixture.customer, new Date().toISOString(), fixture.subscription, fixture.status]);
    assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [fixture.account]), 1);

    await db.query('update ce_accounts set state=$2 where id=$1', [fixture.account, fixture.state]);
    assert.deepEqual((await db.query(`select status,plan_label,renewal_at,cancel_at_period_end,
      provider_customer_id,provider_subscription_id from ce_memberships where account_id=$1`,
      [fixture.account])).rows, [{
      status: 'reconciliation_required',
      plan_label: null,
      renewal_at: null,
      cancel_at_period_end: false,
      provider_customer_id: fixture.customer,
      provider_subscription_id: fixture.subscription,
    }]);
    assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [fixture.account]), 0);

    await db.query("update ce_accounts set state='active' where id=$1", [fixture.account]);
    assert.equal(await scalar('select status from ce_memberships where account_id=$1', [fixture.account]), 'reconciliation_required');
    assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [fixture.account]), 0);
  }
});

test('Stripe reconciliation rejects a null start timestamp without changing mapping or membership', async () => {
  const customer = 'cus_NullStartedFixture';
  await db.query('insert into ce_private.stripe_customers(account_id,customer_id) values ($1,$2)', [owner, customer]);
  await asServer();
  await rejectsQuery(`select public.ce_stripe_update($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [
    customer, null, 'sub_NullStartedFixture', 'active', 'Plus', '2099-01-01T00:00:00.000Z',
    false, 'test-membership', null,
  ], '22004');

  await db.exec('reset role');
  assert.equal(await scalar('select refreshed_at from ce_private.stripe_customers where customer_id=$1', [customer]), null);
  assert.equal(await scalar('select count(*)::int from ce_memberships where account_id=$1', [owner]), 0);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);
});

test('whole-match revisions replay idempotently, isolate same IDs and export complete owner graphs', async () => {
  const operation = randomUUID();
  const id = 'fixture-match';
  const snapshot = graph(id);
  await asServer();
  assert.equal(await write(owner,session,id,0,operation,snapshot),1);
  assert.equal(await write(owner,session,id,0,operation,snapshot),1);
  assert.equal(await write(owner,session,id,0,randomUUID(),snapshot),null);
  const changed = {...snapshot,notes:[]};
  assert.equal(await write(other,otherSession,id,0,randomUUID(),changed),1);
  await asAccount();
  assert.deepEqual(await scalar('select ce_export_matches()'),[{snapshot}]);
  assert.deepEqual((await db.query('select * from ce_sync_page(null,10)')).rows,[{matchId:id,revision:1,snapshot}]);
  await denied('select ce_sync_write($1,$2,$3,$4,$5,$6)',[other,otherSession,id,1,randomUUID(),snapshot]);
  await asAccount(other,otherSession);
  assert.deepEqual(await scalar('select ce_export_matches()'),[{snapshot:changed}]);
});

test('the private archive storage policy blocks client reads even with another permissive policy', async () => {
  await db.query("insert into storage.objects values ($1,'ce-account-exports'),($2,'different')",[randomUUID(),randomUUID()]);
  await asAccount();
  assert.deepEqual((await db.query('select bucket_id from storage.objects')).rows,[{bucket_id:'different'}]);
});

test('invalid mutation retries and broken point parents leave the prior snapshot and revision intact', async () => {
  const operation = randomUUID();
  const id = 'rollback-match';
  const snapshot = graph(id);
  await asServer();
  assert.equal(await write(owner,session,id,0,operation,snapshot),1);
  const sql = 'select ce_sync_write($1,$2,$3,$4,$5,$6)';
  await rejectsQuery(sql,[owner,session,id,0,operation,{...snapshot,notes:[]}],'22023');
  const broken = {...snapshot,points:[{...snapshot.points[0],gameId:'missing-game'}]};
  await rejectsQuery(sql,[owner,session,id,1,randomUUID(),broken],'23503');
  await asAccount();
  assert.deepEqual((await db.query('select * from ce_sync_page()')).rows,[{matchId:id,revision:1,snapshot}]);
});

test('deletion code delivery failure, expiry, replay, session binding and attempt exhaustion fail closed', async () => {
  const id = randomUUID();
  await asServer();
  assert.deepEqual(await transition('start',id,firstCode),{id});
  assert.equal(await transition('verify',id,firstCode,otherSession),null);
  assert.deepEqual(await transition('failed_mail',id,firstCode),{id});
  assert.equal(await transition('verify',id,firstCode),null);
  await db.exec('reset role');
  await db.query("update ce_private.deletions set challenge_digest=$1,code_expires=now()-interval '1 second'",[secondCode]);
  await asServer(); assert.equal(await transition('verify',id,secondCode),null);
  await db.exec('reset role');
  await db.exec("update ce_private.deletions set sent_at=now()-interval '61 seconds'");
  await asServer(); assert.deepEqual(await transition('resend',id,secondCode),{id});
  for(let index=0; index<4; index++) assert.equal(await transition('verify',id,firstCode),null);
  assert.equal(await transition('verify',id,secondCode),null);
});

test('archive link is single-use and deletion worker resumes with a lease after identity erasure', async () => {
  const id = randomUUID();
  const lease = randomUUID();
  const work = (action, worker = lease) => scalar('select ce_privacy_work($1,$2,$3)',[action,worker,id]);
  await asServer();
  for (const [action,value] of [['start',firstCode],['verify',firstCode],['reserve_archive',null],['archive_ready',secondCode],['download',secondCode]]) {
    assert.deepEqual(await transition(action,id,value),{id});
  }
  assert.equal(await transition('download',id,secondCode),null);
  assert.equal(await transition('verify',id,firstCode),null);
  await db.exec('reset role');
  await db.query("insert into ce_memberships(account_id,status) values ($1,'active')",[owner]);
  await asServer(); assert.deepEqual(await transition('confirm',id,'ready'),{id});
  await asAccount(); await denied('select ce_export_matches()');
  await asServer(); assert.equal(await work('claim'),null);
  await db.exec('reset role');
  await db.exec("update ce_private.deletions set archive_requested_at=now()-interval '3 minutes'");
  await asServer(); assert.equal((await work('claim')).state,'queued');
  assert.equal(await work('claim',randomUUID()),null);
  assert.equal(await work('erased'),null);
  await db.exec('reset role');
  await db.query('delete from auth.users where id=$1',[owner]);
  await db.exec("update ce_private.deletions set lease_until=now()-interval '1 second'");
  await asServer();
  const resumed = randomUUID();
  assert.equal((await work('claim',resumed)).state,'queued');
  assert.equal(await work('erased'),null);
  assert.deepEqual(await work('erased',resumed),{id});
  assert.deepEqual(await work('done',resumed),{id});
  assert.equal(await work('claim'),null);
});

test('standalone export is throttled, bound to the original session and consumed once', async () => {
  const request = randomUUID();
  const link = (actorSession, issue) => scalar('select ce_export_link($1,$2,$3,$4,$5)', [owner,actorSession,request,firstCode,issue]);
  await asAccount(); await denied('select ce_export_link($1,$2,$3,$4,$5)',[owner,session,request,firstCode,true]);
  await asServer();
  assert.equal(await link(session,true),true);
  assert.equal(await link(session,true),false);
  assert.equal(await link(otherSession,false),false);
  assert.equal(await link(session,false),true);
  assert.equal(await link(session,false),false);
});

test('Stripe customer provisioning is leased and deletion can inspect an unfinished reservation', async () => {
  const lease = randomUUID();
  const checkout = (id, release = false) => scalar('select ce_stripe_checkout_lease($1,$2,$3)',[owner,id,release]);
  const map = (id) => scalar('select ce_stripe_customer($1,$2,$3)',[owner,'cus_Fixture',id]);
  await asServer();
  assert.equal(await checkout(lease),true);
  assert.equal(await checkout(randomUUID()),false);
  assert.equal(await map(randomUUID()),null);
  assert.equal(await scalar('select ce_stripe_delete_customer($1)',[owner]),null);
  await db.exec('reset role');
  await db.query("update ce_accounts set state='deleting' where id=$1",[owner]);
  await asServer();
  assert.deepEqual(await scalar('select ce_stripe_delete_customer($1)',[owner]),{id:null,busy:true,retryable:true});
  assert.equal(await map(lease),'cus_Fixture');
  assert.equal(await checkout(lease,true),true);
  assert.deepEqual(await scalar('select ce_stripe_delete_customer($1)',[owner]),{id:'cus_Fixture',busy:false,retryable:true});
  assert.equal(await checkout(randomUUID()),false);
});

test('Stripe reconciliation conflicts fail closed and reject stale snapshots', async () => {
  const customer = 'cus_ConflictFixture';
  const first = '2026-11-28T00:00:00.000Z';
  const conflict = '2026-11-28T00:01:00.000Z';
  const next = '2026-11-28T00:02:00.000Z';
  const active = (started) => scalar(`select ce_stripe_update($1,$2,'sub_Fixture','active','Fixture',
    now()+interval '1 day',false,'test-membership',null)`, [customer,started]);
  const flag = (started) => scalar('select ce_stripe_reconciliation_conflict($1,$2)', [customer,started]);

  await asAccount();
  await denied('select ce_stripe_reconciliation_conflict($1,$2)', [customer,conflict]);
  await db.exec('set local role anon');
  await denied('select ce_stripe_reconciliation_conflict($1,$2)', [customer,conflict]);
  await asServer();
  const lease = randomUUID();
  assert.equal(await scalar('select ce_stripe_checkout_lease($1,$2,false)', [owner,lease]), true);
  assert.equal(await scalar('select ce_stripe_customer($1,$2,$3)', [owner,customer,lease]), customer);

  // An ambiguous first event must leave an explicit state even without prior membership.
  await flag(first);
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'reconciliation_required');
  await active(conflict);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 1);

  // An older ambiguity cannot overwrite newer legitimate data.
  await flag(first);
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'active');

  await flag(next);
  const { rows } = await db.query(`select status,plan_label,renewal_at,provider_subscription_id,cancel_at_period_end
    from ce_memberships where account_id=$1`, [owner]);
  assert.deepEqual(rows, [{ status: 'reconciliation_required', plan_label: null, renewal_at: null,
    provider_subscription_id: null, cancel_at_period_end: false }]);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);

  // Authenticated owner sees reconciliation_required and zero entitlements, and equal/null/unknown inputs are no-ops.
  await asAccount();
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'reconciliation_required');
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);
  await asServer();
  await flag(next);
  await flag(null);
  await scalar('select ce_stripe_reconciliation_conflict($1,$2)', ['cus_Unknown', '2026-11-28T00:05:00.000Z']);
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'reconciliation_required');

  // Non-default entitlements are also cleared on reconciliation conflict, and null subscription cancels cleanly.
  await db.query(`insert into ce_entitlements(account_id,feature,valid_until) values($1,'extra-feature',now()+interval '1 day')`, [owner]);
  await flag('2026-11-28T00:02:30.000Z');
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);
  await scalar(`select ce_stripe_update($1,'2026-11-28T00:02:45.000Z',null,'canceled',null,null,false,null,null)`, [customer]);
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'canceled');

  await active(conflict);
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'canceled');
  await active('2026-11-28T00:03:00.000Z');
  assert.equal(await scalar('select status from ce_memberships where account_id=$1', [owner]), 'active');
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 1);

  // Active/trialing snapshots with no future renewal are normalized to canceled.
  await scalar(`select ce_stripe_update($1,'2026-11-28T00:03:30.000Z','sub_Expired','active','Fixture',
    '2026-11-28T00:03:00.000Z',false,'test-membership',null)`, [customer]);
  assert.deepEqual((await db.query(`select status,plan_label,renewal_at,provider_subscription_id,cancel_at_period_end
    from ce_memberships where account_id=$1`, [owner])).rows,
    [{ status: 'canceled', plan_label: null, renewal_at: null,
      provider_subscription_id: 'sub_Expired', cancel_at_period_end: false }]);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);

  // Clearing an active subscription with null p_subscription must clear stale plan_label/provider_subscription_id and entitlements.
  await scalar(`select ce_stripe_update($1,'2026-11-28T00:04:00.000Z',null,'canceled',null,null,false,null,null)`, [customer]);
  const cleared = (await db.query(`select status,plan_label,renewal_at,provider_subscription_id,cancel_at_period_end
    from ce_memberships where account_id=$1`, [owner])).rows;
  assert.deepEqual(cleared, [{ status: 'canceled', plan_label: null, renewal_at: null,
    provider_subscription_id: null, cancel_at_period_end: false }]);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);

  const replacementCustomer = 'cus_ReplacementFixture';
  await db.exec('reset role');
  await db.query('update ce_private.stripe_customers set customer_id=$2 where account_id=$1', [owner, replacementCustomer]);
  await asServer();
  await scalar(`select ce_stripe_update($1,'2026-11-28T00:04:15.000Z','sub_Replacement','active','Replacement',
    now()+interval '1 day',false,'test-membership',null)`, [replacementCustomer]);
  assert.equal(await scalar('select provider_customer_id from ce_memberships where account_id=$1', [owner]), replacementCustomer);
  assert.equal(await scalar('select provider_subscription_id from ce_memberships where account_id=$1', [owner]), 'sub_Replacement');

  const emptyReplacementCustomer = 'cus_EmptyReplacementFixture';
  await db.exec('reset role');
  await db.query('update ce_private.stripe_customers set customer_id=$2 where account_id=$1', [owner, emptyReplacementCustomer]);
  await asServer();
  await scalar(`select ce_stripe_update($1,'2026-11-28T00:04:30.000Z',null,'canceled',null,null,false,null,null)`,
    [emptyReplacementCustomer]);
  assert.deepEqual((await db.query(`select status,plan_label,renewal_at,cancel_at_period_end,
    provider_customer_id,provider_subscription_id from ce_memberships where account_id=$1`, [owner])).rows,
    [{ status: 'canceled', plan_label: null, renewal_at: null, cancel_at_period_end: false,
      provider_customer_id: emptyReplacementCustomer, provider_subscription_id: null }]);
  assert.equal(await scalar('select count(*)::int from ce_entitlements where account_id=$1', [owner]), 0);
});

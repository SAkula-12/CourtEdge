-- Phase 1B. Apply only to an approved disposable or development Supabase database.
begin;

create schema ce_private;
revoke all on schema ce_private from public, anon, authenticated;

create table public.ce_accounts (
  id uuid primary key references auth.users(id) on delete cascade,
  admitted_email text not null check (admitted_email = lower(admitted_email)),
  age_category text not null check (age_category in ('teen', 'adult')),
  assurance text not null default 'self_declared' check (assurance = 'self_declared'),
  state text not null default 'active' check (state in ('active', 'deleting', 'suspended')),
  display_name text check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.ce_profiles (
  account_id uuid primary key references public.ce_accounts(id) on delete cascade,
  experience text check (char_length(experience) <= 60),
  competitive_level text check (char_length(competitive_level) <= 60),
  rating text check (char_length(rating) <= 32),
  dominant_hand text check (char_length(dominant_hand) <= 32),
  backhand text check (char_length(backhand) <= 32),
  surface text check (char_length(surface) <= 32),
  play_frequency text check (char_length(play_frequency) <= 40),
  practice_frequency text check (char_length(practice_frequency) <= 40),
  goals text check (char_length(goals) <= 300),
  improvement text check (char_length(improvement) <= 300)
);

create table public.ce_preferences (
  account_id uuid primary key references public.ce_accounts(id) on delete cascade,
  scoring_format text check (char_length(scoring_format) <= 30),
  third_set_format text check (char_length(third_set_format) <= 30)
);

create table public.ce_memberships (
  account_id uuid primary key references public.ce_accounts(id) on delete cascade,
  status text not null check (status in ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused', 'incomplete')),
  plan_label text check (char_length(plan_label) <= 80),
  renewal_at timestamptz,
  cancel_at_period_end boolean not null default false,
  provider_customer_id text unique,
  provider_subscription_id text unique
);

create table public.ce_entitlements (
  account_id uuid not null references public.ce_accounts(id) on delete cascade,
  feature text not null check (feature ~ '^[a-z][a-z0-9_.-]{0,63}$'),
  valid_until timestamptz not null,
  usage_limit integer check (usage_limit >= 0),
  primary key (account_id, feature)
);

create table ce_private.invites (
  code_digest text primary key check (code_digest ~ '^[a-f0-9]{64}$'),
  email text not null check (email = lower(email)),
  expires_at timestamptz not null,
  reserved_until timestamptz,
  reservation_id uuid,
  consumed_at timestamptz
);

create table ce_private.rate_buckets (
  bucket text not null,
  interval_start bigint not null,
  hits integer not null check (hits > 0),
  primary key (bucket, interval_start)
);

create table ce_private.revoked_sessions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  account_id uuid not null references public.ce_accounts(id) on delete cascade,
  revoked_at timestamptz not null default now()
);
create index ce_revoked_account on ce_private.revoked_sessions(account_id);

create function ce_private.verify_subject(subject uuid, session_key text, include_deleting boolean)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.id
  from public.ce_accounts a
  join auth.users u on u.id = a.id
  join auth.sessions s on s.user_id = a.id
  where a.id = subject and s.id::text = session_key
    and (s.not_after is null or s.not_after > now())
    and u.email_confirmed_at is not null and lower(u.email) = a.admitted_email
    and a.age_category = 'adult'
    and (a.state = 'active' or (include_deleting and a.state = 'deleting'))
    and not exists (select 1 from ce_private.revoked_sessions r
                    where r.session_id = s.id)
$$;

create function ce_private.verified_account(include_deleting boolean default false)
returns uuid language sql stable security definer set search_path = '' as $$
  select ce_private.verify_subject(auth.uid(), auth.jwt()->>'session_id', include_deleting)
$$;

create function ce_private.active_account()
returns uuid language sql stable security definer set search_path = '' as $$
  select ce_private.verified_account(false)
$$;

create function public.ce_my_account()
returns table (id uuid, age_category text, display_name text, state text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.age_category, a.display_name, a.state
  from public.ce_accounts a where a.id = (select ce_private.verified_account(true))
$$;

create function public.ce_save_display_name(alias text)
returns void language plpgsql security definer set search_path = '' as $$
declare owner uuid := ce_private.active_account();
begin
  if owner is null then raise insufficient_privilege; end if;
  update public.ce_accounts set display_name = alias where id = owner;
end
$$;

create function public.ce_reserve_invite(digest text, address text, lease uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update ce_private.invites
  set reservation_id = lease, reserved_until = now() + interval '10 minutes'
  where code_digest = digest and email = address and expires_at > now()
    and consumed_at is null and (reserved_until is null or reserved_until <= now());
  return found;
end
$$;

create function public.ce_finish_invite(digest text, lease uuid, subject uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare address text;
begin
  update ce_private.invites
  set consumed_at = now(), reserved_until = null
  where code_digest = digest and reservation_id = lease
    and reserved_until > now() and expires_at > now() and consumed_at is null
    and exists (select 1 from auth.users u where u.id = subject and lower(u.email) = invites.email
                and u.email_confirmed_at is null)
  returning email into address;
  if not found then return false; end if;
  insert into public.ce_accounts (id, admitted_email, age_category) values (subject, address, 'adult');
  return true;
end
$$;

create function public.ce_retry_invite(p_digest text, p_email text)
returns uuid language sql stable security definer set search_path='' as $$
  select a.id from ce_private.invites i
  join public.ce_accounts a on a.admitted_email=i.email
  join auth.users u on u.id=a.id
  where i.code_digest=p_digest and i.email=p_email and i.consumed_at is not null
    and i.expires_at>now() and a.state='active' and u.email_confirmed_at is null
    and lower(u.email)=i.email
  limit 1
$$;
revoke all on function public.ce_retry_invite(text,text) from public,anon,authenticated;
grant execute on function public.ce_retry_invite(text,text) to service_role;

create function public.ce_invite_unfinished(p_digest text,p_lease uuid,p_marker text)
returns uuid language sql stable security definer set search_path='' as $$
  select u.id from ce_private.invites i join auth.users u on lower(u.email)=i.email
  where i.code_digest=p_digest and i.reservation_id=p_lease and i.reserved_until>now()
    and i.expires_at>now() and i.consumed_at is null and u.email_confirmed_at is null
    and p_marker ~ '^[a-f0-9]{64}$' and u.raw_user_meta_data->>'ce_enrollment' = p_marker
    and not exists(select 1 from public.ce_accounts a where a.id=u.id)
  limit 1
$$;
revoke all on function public.ce_invite_unfinished(text,uuid,text) from public,anon,authenticated;
grant execute on function public.ce_invite_unfinished(text,uuid,text) to service_role;

create function public.ce_take_rate_limit(bucket_key text, max_hits integer, seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  window_start bigint;
  accepted integer;
begin
  if char_length(bucket_key) not between 1 and 100 or max_hits not between 1 and 200
     or seconds not between 60 and 86400 then raise invalid_parameter_value; end if;
  window_start := floor(extract(epoch from now()) / seconds)::bigint * seconds;
  delete from ce_private.rate_buckets b where b.bucket = bucket_key and b.interval_start < window_start;
  insert into ce_private.rate_buckets as b (bucket, interval_start, hits) values (bucket_key, window_start, 1)
  on conflict (bucket, interval_start) do update set hits = b.hits + 1 where b.hits < max_hits
  returning hits into accepted;
  return accepted is not null;
end
$$;
create index ce_rate_age on ce_private.rate_buckets(interval_start);

create function public.ce_revoke_sessions(all_devices boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare owner uuid := ce_private.verified_account(true);
begin
  if owner is null then raise insufficient_privilege; end if;
  insert into ce_private.revoked_sessions (session_id, account_id)
  select s.id, owner
  from auth.sessions s where s.user_id = owner
    and (all_devices or s.id::text = auth.jwt()->>'session_id')
  on conflict (session_id) do nothing;
end
$$;

create table public.ce_matches (
  account_id uuid not null references public.ce_accounts(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  revision integer not null check (revision > 0),
  record jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, id)
);

create table public.ce_sets (
  account_id uuid not null,
  match_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  ordinal integer not null,
  record jsonb not null,
  primary key (account_id, match_id, id),
  foreign key (account_id, match_id) references public.ce_matches(account_id, id) on delete cascade
);

create table public.ce_games (
  account_id uuid not null,
  match_id text not null,
  set_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  ordinal integer not null,
  record jsonb not null,
  primary key (account_id, match_id, id),
  foreign key (account_id, match_id, set_id) references public.ce_sets(account_id, match_id, id) on delete cascade
);
create index ce_games_parent on public.ce_games(account_id, match_id, set_id);

create table public.ce_points (
  account_id uuid not null,
  match_id text not null,
  game_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  ordinal integer not null,
  record jsonb not null,
  primary key (account_id, match_id, id),
  foreign key (account_id, match_id, game_id) references public.ce_games(account_id, match_id, id) on delete cascade
);
create index ce_points_parent on public.ce_points(account_id, match_id, game_id);

create table public.ce_notes (
  account_id uuid not null,
  match_id text not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  ordinal integer not null,
  record jsonb not null,
  primary key (account_id, match_id, id),
  foreign key (account_id, match_id) references public.ce_matches(account_id, id) on delete cascade
);

create table ce_private.sync_receipts (
  account_id uuid not null,
  match_id text not null,
  operation_id uuid not null,
  request_digest bytea not null,
  revision integer not null,
  primary key (account_id, match_id, operation_id),
  foreign key (account_id, match_id) references public.ce_matches(account_id, id) on delete cascade
);

create function ce_private.match_snapshot(owner uuid, match_key text, match_record jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'match', match_record,
    'sets', coalesce((select jsonb_agg(record order by ordinal) from public.ce_sets where account_id = owner and match_id = match_key), '[]'),
    'games', coalesce((select jsonb_agg(record order by ordinal) from public.ce_games where account_id = owner and match_id = match_key), '[]'),
    'points', coalesce((select jsonb_agg(record order by ordinal) from public.ce_points where account_id = owner and match_id = match_key), '[]'),
    'notes', coalesce((select jsonb_agg(record order by ordinal) from public.ce_notes where account_id = owner and match_id = match_key), '[]')
  )
$$;

create function public.ce_sync_page(after_id text default null, page_size integer default 10)
returns table ("matchId" text, revision integer, snapshot jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.revision, ce_private.match_snapshot(m.account_id, m.id, m.record)
  from public.ce_matches m
  where m.account_id = (select ce_private.active_account())
    and (after_id is null or m.id > after_id)
  order by m.id limit greatest(1, least(page_size, 10))
$$;

create function public.ce_sync_write(
  subject uuid, session_key text, match_key text, expected_revision integer, operation uuid, snapshot jsonb
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := ce_private.verify_subject(subject, session_key, false);
  old_revision integer;
  new_revision integer;
  prior ce_private.sync_receipts%rowtype;
  fingerprint bytea;
begin
  if owner is null then raise insufficient_privilege; end if;
  if match_key is null or match_key !~ '^[A-Za-z0-9_-]{1,100}$' or expected_revision is null
     or expected_revision < 0 or operation is null or snapshot is null
     or octet_length(snapshot::text) > 786432 or jsonb_typeof(snapshot) <> 'object'
     or jsonb_typeof(snapshot->'match') is distinct from 'object'
     or snapshot->'match'->>'id' is distinct from match_key
     or jsonb_typeof(snapshot->'sets') is distinct from 'array'
     or jsonb_typeof(snapshot->'games') is distinct from 'array'
     or jsonb_typeof(snapshot->'points') is distinct from 'array'
     or jsonb_typeof(snapshot->'notes') is distinct from 'array'
  then raise invalid_parameter_value; end if;
  if jsonb_array_length(snapshot->'sets') > 20 or jsonb_array_length(snapshot->'games') > 300
     or jsonb_array_length(snapshot->'points') > 3000 or jsonb_array_length(snapshot->'notes') > 300
     or exists (
       select 1 from (
         select value from jsonb_array_elements(snapshot->'sets')
         union all select value from jsonb_array_elements(snapshot->'games')
         union all select value from jsonb_array_elements(snapshot->'points')
         union all select value from jsonb_array_elements(snapshot->'notes')
       ) nodes where jsonb_typeof(value) <> 'object' or value->>'matchId' is distinct from match_key
     )
  then raise invalid_parameter_value; end if;

  perform pg_advisory_xact_lock(hashtextextended(owner::text || '/' || match_key, 0));
  fingerprint := sha256(convert_to(jsonb_build_array(expected_revision, snapshot)::text, 'UTF8'));
  select * into prior from ce_private.sync_receipts
  where account_id = owner and match_id = match_key and operation_id = operation;
  if found then
    if prior.request_digest <> fingerprint then raise invalid_parameter_value; end if;
    return prior.revision;
  end if;
  select revision into old_revision from public.ce_matches where account_id = owner and id = match_key;
  if coalesce(old_revision, 0) <> expected_revision then return null; end if;
  new_revision := expected_revision + 1;
  insert into public.ce_matches (account_id, id, revision, record)
  values (owner, match_key, new_revision, snapshot->'match')
  on conflict (account_id, id) do update set revision = excluded.revision,
    record = excluded.record, updated_at = now();
  delete from public.ce_sets where account_id = owner and match_id = match_key;
  delete from public.ce_notes where account_id = owner and match_id = match_key;
  insert into public.ce_sets (account_id, match_id, id, ordinal, record)
  select owner, match_key, row->>'id', idx, row from jsonb_array_elements(snapshot->'sets') with ordinality as r(row, idx);
  insert into public.ce_games (account_id, match_id, set_id, id, ordinal, record)
  select owner, match_key, row->>'setId', row->>'id', idx, row from jsonb_array_elements(snapshot->'games') with ordinality as r(row, idx);
  insert into public.ce_points (account_id, match_id, game_id, id, ordinal, record)
  select owner, match_key, row->>'gameId', row->>'id', idx, row from jsonb_array_elements(snapshot->'points') with ordinality as r(row, idx);
  insert into public.ce_notes (account_id, match_id, id, ordinal, record)
  select owner, match_key, row->>'id', idx, row from jsonb_array_elements(snapshot->'notes') with ordinality as r(row, idx);
  insert into ce_private.sync_receipts values (owner, match_key, operation, fingerprint, new_revision);
  return new_revision;
end
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['ce_accounts','ce_profiles','ce_preferences','ce_memberships','ce_entitlements',
      'ce_matches','ce_sets','ce_games','ce_points','ce_notes'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
  end loop;
  foreach table_name in array array['invites', 'rate_buckets', 'revoked_sessions', 'sync_receipts'] loop
    execute format('alter table ce_private.%I enable row level security', table_name);
  end loop;
end $$;

create policy ce_profiles_own on public.ce_profiles to authenticated
  using (account_id = (select ce_private.active_account()))
  with check (account_id = (select ce_private.active_account()));
create policy ce_preferences_own on public.ce_preferences to authenticated
  using (account_id = (select ce_private.active_account()))
  with check (account_id = (select ce_private.active_account()));
create policy ce_memberships_own on public.ce_memberships for select to authenticated
  using (account_id = (select ce_private.active_account()));
create policy ce_entitlements_own on public.ce_entitlements for select to authenticated
  using (account_id = (select ce_private.active_account()) and valid_until > now()
    and exists (select 1 from public.ce_memberships m where m.account_id = ce_entitlements.account_id
      and m.status in ('active', 'trialing')));

revoke all on all tables in schema ce_private from public, anon, authenticated;
revoke all on all functions in schema ce_private from public, anon, authenticated;
grant execute on function ce_private.active_account() to authenticated;
grant select, insert, update, delete on public.ce_profiles, public.ce_preferences to authenticated;
grant select (account_id, status, plan_label, renewal_at, cancel_at_period_end) on public.ce_memberships to authenticated;
grant select on public.ce_entitlements to authenticated;
grant select, insert, update, delete on all tables in schema ce_private to service_role;
grant usage on schema ce_private to service_role;
grant select on public.ce_accounts, public.ce_matches, public.ce_sets, public.ce_games, public.ce_points,
  public.ce_notes, public.ce_memberships, public.ce_entitlements to service_role;

revoke all on function public.ce_my_account(), public.ce_save_display_name(text),
  public.ce_sync_page(text, integer), public.ce_sync_write(uuid, text, text, integer, uuid, jsonb), public.ce_revoke_sessions(boolean),
  public.ce_reserve_invite(text, text, uuid), public.ce_finish_invite(text, uuid, uuid),
  public.ce_take_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.ce_my_account(), public.ce_save_display_name(text), public.ce_revoke_sessions(boolean),
  public.ce_sync_page(text, integer) to authenticated;
grant execute on function public.ce_reserve_invite(text, text, uuid), public.ce_finish_invite(text, uuid, uuid),
  public.ce_take_rate_limit(text, integer, integer), public.ce_sync_write(uuid, text, text, integer, uuid, jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ce-account-exports', 'ce-account-exports', false, 16777216, array['application/json']);
-- The bucket is private. A restrictive policy also blocks pre-existing broad client policies.
create policy ce_exports_server_only on storage.objects as restrictive to anon, authenticated
  using (bucket_id <> 'ce-account-exports') with check (bucket_id <> 'ce-account-exports');

commit;

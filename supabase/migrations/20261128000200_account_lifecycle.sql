begin;
-- Account deletion requests are bound to the provider's live session and verified address.
-- No customer role can call the transition RPC, inspect challenge material or select objects.
create table ce_private.deletions (
  id uuid primary key,
  owner_id uuid not null unique,
  session_id uuid not null,
  state text not null check (state in ('code','verified','archive_ready','queued','notify')),
  challenge_digest text,
  email_binding text not null,
  recipient text,
  attempts smallint not null default 0,
  sends smallint not null default 0,
  opened_at timestamptz not null default now(),
  sent_at timestamptz,
  code_expires timestamptz,
  confirmed_until timestamptz,
  download_digest text,
  download_expires timestamptz,
  archive_exists boolean not null default false,
  archive_requested_at timestamptz,
  lease uuid,
  lease_until timestamptz
);
alter table ce_private.deletions enable row level security;
revoke all on ce_private.deletions from public, anon, authenticated;
create index ce_deletions_pending on ce_private.deletions (state, lease_until);

-- A single statement-level snapshot across all five tennis relations. Reject oversized synchronous
-- archives explicitly before constructing the aggregate. Projection/attachment encoding is server-side.
create function public.ce_export_matches()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner uuid := ce_private.active_account();
declare bytes bigint;
begin
  if owner is null then raise insufficient_privilege; end if;
  select coalesce(sum(len),0) into bytes from (
    select octet_length(record::text) len from public.ce_matches where account_id=owner
    union all select octet_length(record::text) from public.ce_sets where account_id=owner
    union all select octet_length(record::text) from public.ce_games where account_id=owner
    union all select octet_length(record::text) from public.ce_points where account_id=owner
    union all select octet_length(record::text) from public.ce_notes where account_id=owner
  ) rows;
  if bytes>16777216 then raise exception 'Archive exceeds synchronous limit' using errcode='54000'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('snapshot',ce_private.match_snapshot(owner,m.id,m.record))
    order by m.id),'[]'::jsonb) from public.ce_matches m where m.account_id=owner);
end $$;
revoke all on function public.ce_export_matches() from public, anon, authenticated;
grant execute on function public.ce_export_matches() to authenticated;

create function public.ce_privacy_transition(p_action text, p_owner uuid, p_session uuid,
  p_email text, p_request uuid, p_binding text, p_value text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d ce_private.deletions%rowtype;
  now_at timestamptz := clock_timestamp();
begin
  -- Recheck at time of mutation even when the web DAL already admitted this user.
  perform 1 from public.ce_accounts a join auth.users u on u.id=a.id
    join auth.sessions s on s.user_id=u.id
    where a.id=p_owner and a.state='active' and a.age_category='adult' and s.id=p_session
      and (s.not_after is null or s.not_after>now_at)
      and u.email_confirmed_at is not null and lower(u.email)=lower(p_email) and lower(u.email)=a.admitted_email
      and not exists (select 1 from ce_private.revoked_sessions r where r.session_id=s.id)
    for update of a;
  if not found or p_binding is null or p_binding !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into d from ce_private.deletions where owner_id=p_owner for update;
  if p_action='start' then
    if p_value is null or p_value !~ '^[0-9a-f]{64}$' or p_request is null then return null; end if;
    if d.id is not null then
      -- One challenge/hour per account across every session. The same challenge can be resent.
      if d.opened_at > now_at - interval '1 hour' or d.state in ('queued','notify') or d.archive_exists then return null; end if;
      delete from ce_private.deletions where id=d.id;
    end if;
    insert into ce_private.deletions(id,owner_id,session_id,state,challenge_digest,email_binding,
      sends, sent_at,code_expires)
      values(p_request,p_owner,p_session,'code',p_value,p_binding,1,now_at,now_at+interval '10 minutes');
    return jsonb_build_object('id',p_request);
  end if;
  if d.id is null or d.session_id<>p_session or d.email_binding<>p_binding then return null; end if;
  if p_action='view' then
    if (d.state='code' and d.opened_at + interval '30 minutes' <= now_at)
      or (d.state in ('verified','archive_ready') and d.confirmed_until<=now_at) then return null; end if;
    return jsonb_build_object('id',d.id,'state',d.state,'canResend',
      d.state='code' and d.sends<3 and d.attempts<5 and d.sent_at+interval '60 seconds'<=now_at);
  end if;
  if d.id is distinct from p_request then return null; end if;
  if p_action='resend' and d.state='code' and d.sends<3 and d.attempts<5
      and d.sent_at+interval '60 seconds'<=now_at and d.opened_at+interval '30 minutes'>now_at
      and p_value ~ '^[0-9a-f]{64}$' then
    update ce_private.deletions set challenge_digest=p_value, sends=sends+1, sent_at=now_at,
      code_expires=now_at+interval '10 minutes' where id=d.id;
  elsif p_action='failed_mail' and d.state='code' and d.challenge_digest=p_value then
    update ce_private.deletions set challenge_digest=null where id=d.id;
  elsif p_action='verify' and d.state='code' and d.attempts<5 and d.code_expires>now_at then
    update ce_private.deletions set attempts=attempts+1 where id=d.id;
    if p_value is null or d.challenge_digest is distinct from p_value then return null; end if;
    update ce_private.deletions set challenge_digest=null,state='verified',
      confirmed_until=now_at+interval '30 minutes' where id=d.id;
  elsif p_action='reserve_archive' and d.state in ('verified','archive_ready') and d.confirmed_until>now_at
      and (d.archive_requested_at is null or d.archive_requested_at+interval '60 seconds'<=now_at) then
    -- Reserve a deterministic object path before touching Storage, so a crash can be cleaned up.
    update ce_private.deletions set state='verified',archive_exists=true,archive_requested_at=now_at,
      download_digest=null, download_expires=null where id=d.id;
  elsif p_action='archive_ready' and d.state='verified' and d.archive_exists and d.confirmed_until>now_at
      and p_value ~ '^[0-9a-f]{64}$' then
    update ce_private.deletions set state='archive_ready',download_digest=p_value,
      download_expires=least(d.confirmed_until,now_at+interval '15 minutes') where id=d.id;
  elsif p_action='archive_failed' and d.state='archive_ready' and d.download_digest=p_value then
    update ce_private.deletions set state='verified',download_digest=null,download_expires=null where id=d.id;
  elsif p_action='download' and d.state='archive_ready' and d.download_digest=p_value and d.download_expires>now_at then
    update ce_private.deletions set download_digest=null where id=d.id;
  elsif p_action='confirm' and d.state in ('verified','archive_ready') and d.confirmed_until>now_at
      and (p_value='skip' or (p_value='ready' and d.state='archive_ready')) then
    update ce_private.deletions set state='queued',recipient=p_email,download_digest=null where id=d.id;
    update public.ce_accounts set state='deleting' where id=p_owner;
  else
    return null;
  end if;
  return jsonb_build_object('id',d.id);
end $$;
revoke all on function public.ce_privacy_transition(text,uuid,uuid,text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.ce_privacy_transition(text,uuid,uuid,text,uuid,text,text) to service_role;

-- Server-only worker. A lease makes deletion resumable after an interruption at any stage.
create function public.ce_privacy_work(p_action text,p_lease uuid,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d ce_private.deletions%rowtype;
begin
  if p_lease is null then return null; end if;
  if p_action='claim' then
    select * into d from ce_private.deletions
      where (p_id is null or id=p_id) and (lease_until is null or lease_until<now())
      and (state in ('queued','notify') or (opened_at < now()-interval '1 hour'
        and (code_expires is null or code_expires<=now()) and (confirmed_until is null or confirmed_until<=now())))
      and (archive_requested_at is null or archive_requested_at < now()-interval '2 minutes')
      order by opened_at for update skip locked limit 1;
    if not found then return null; end if;
    update ce_private.deletions set lease=p_lease,lease_until=now()+interval '2 minutes' where id=d.id;
    return jsonb_build_object('id',d.id,'owner',d.owner_id,'state',d.state,
      'recipient',d.recipient,'archive',d.archive_exists);
  end if;
  select * into d from ce_private.deletions where id=p_id and lease=p_lease and lease_until>now() for update;
  if not found then return null; end if;
  if p_action='erased' and d.state='queued' and not exists(select 1 from auth.users where id=d.owner_id) then
    delete from ce_private.invites where email=lower(d.recipient);
    update ce_private.deletions set state='notify',archive_exists=false where id=d.id;
  elsif p_action='done' and (d.state='notify' or (d.state not in ('queued','notify') and d.opened_at < now()-interval '1 hour')) then
    delete from ce_private.deletions where id=d.id;
  else
    return null;
  end if;
  return jsonb_build_object('id',d.id);
end $$;
revoke all on function public.ce_privacy_work(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.ce_privacy_work(text,uuid,uuid) to service_role;
commit;

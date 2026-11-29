begin;
create table ce_private.export_links (
  owner_id uuid primary key references public.ce_accounts(id) on delete cascade,
  id uuid not null unique,
  session_id text not null,
  token_digest text,
  requested_at timestamptz not null default now()
);
alter table ce_private.export_links enable row level security;
revoke all on ce_private.export_links from public, anon, authenticated;

create function public.ce_export_link(p_owner uuid, p_session text, p_id uuid, p_digest text, p_issue boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if ce_private.verify_subject(p_owner,p_session,false) is null or p_digest is null
      or p_digest !~ '^[a-f0-9]{64}$' then return false; end if;
  if p_issue then
    insert into ce_private.export_links as link (owner_id,id,session_id,token_digest)
      values(p_owner,p_id,p_session,p_digest)
      on conflict(owner_id) do update set id=excluded.id,session_id=excluded.session_id,
        token_digest=excluded.token_digest,requested_at=now()
      where link.requested_at <= now()-interval '1 minute';
  else
    update ce_private.export_links set token_digest=null where owner_id=p_owner and id=p_id
      and session_id=p_session and token_digest=p_digest and requested_at>now()-interval '15 minutes';
  end if;
  return found;
end $$;
revoke all on function public.ce_export_link(uuid,text,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.ce_export_link(uuid,text,uuid,text,boolean) to service_role;

create function public.ce_prune_account_requests()
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from ce_private.rate_buckets where (bucket,interval_start) in (
    select bucket,interval_start from ce_private.rate_buckets
    where interval_start<extract(epoch from now()-interval '1 day') order by interval_start limit 1000);
  delete from ce_private.invites where code_digest in (
    select code_digest from ce_private.invites where expires_at<=now() order by expires_at limit 1000);
  delete from ce_private.export_links where owner_id in (
    select owner_id from ce_private.export_links where requested_at<=now()-interval '15 minutes' order by requested_at limit 1000);
end $$;
revoke all on function public.ce_prune_account_requests() from public,anon,authenticated;
grant execute on function public.ce_prune_account_requests() to service_role;
commit;

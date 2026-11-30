begin;

-- Existing invitations and the existing email/password registration flow keep their purpose.
alter table ce_private.invites add column purpose text not null default 'password'
  check (purpose in ('password', 'google'));

create or replace function public.ce_reserve_invite(digest text, address text, lease uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update ce_private.invites set reservation_id=lease, reserved_until=now()+interval '10 minutes'
    where purpose='password' and code_digest=digest and email=address and expires_at>now()
      and consumed_at is null and (reserved_until is null or reserved_until<=now());
  return found;
end $$;

create or replace function public.ce_finish_invite(digest text, lease uuid, subject uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare address text;
begin
  update ce_private.invites set consumed_at=now(), reserved_until=null
    where purpose='password' and code_digest=digest and reservation_id=lease
      and reserved_until>now() and expires_at>now() and consumed_at is null
      and exists (select 1 from auth.users u where u.id=subject and lower(u.email)=invites.email
        and u.email_confirmed_at is null)
    returning email into address;
  if not found then return false; end if;
  insert into public.ce_accounts(id,admitted_email) values(subject,address);
  return true;
end $$;

create or replace function public.ce_retry_invite(p_digest text, p_email text)
returns uuid language sql stable security definer set search_path='' as $$
  select a.id from ce_private.invites i
  join public.ce_accounts a on a.admitted_email=i.email
  join auth.users u on u.id=a.id
  where i.purpose='password' and i.code_digest=p_digest and i.email=p_email
    and i.consumed_at is not null and i.expires_at>now() and a.state='active'
    and u.email_confirmed_at is null and lower(u.email)=i.email
  limit 1
$$;

create or replace function public.ce_invite_unfinished(p_digest text,p_lease uuid,p_marker text)
returns uuid language sql stable security definer set search_path='' as $$
  select u.id from ce_private.invites i join auth.users u on lower(u.email)=i.email
  where i.purpose='password' and i.code_digest=p_digest and i.reservation_id=p_lease
    and i.reserved_until>now() and i.expires_at>now() and i.consumed_at is null and u.email_confirmed_at is null
    and p_marker ~ '^[a-f0-9]{64}$' and u.raw_user_meta_data->>'ce_enrollment'=p_marker
    and not exists(select 1 from public.ce_accounts a where a.id=u.id)
  limit 1
$$;

create function public.ce_google_invite_reserve(p_digest text,p_email text,p_lease uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update ce_private.invites set reservation_id=p_lease, reserved_until=now()+interval '10 minutes'
    where purpose='google' and code_digest=p_digest and email=p_email and p_lease is not null
      and expires_at>now() and consumed_at is null and (reserved_until is null or reserved_until<=now());
  return found;
end $$;

-- A retry can recover only the Auth user our server provisioned for this invitation.
-- Google can have confirmed the placeholder before an earlier callback was interrupted.
create function public.ce_google_invite_subject(p_digest text,p_lease uuid,p_marker text)
returns uuid language sql stable security definer set search_path='' as $$
  select u.id from ce_private.invites i join auth.users u on lower(u.email)=i.email
  where i.purpose='google' and i.code_digest=p_digest and i.reservation_id=p_lease
    and i.reserved_until>now() and i.expires_at>now() and i.consumed_at is null
    and p_marker ~ '^[a-f0-9]{64}$' and u.raw_app_meta_data->>'ce_google_enrollment'=p_marker
    and not exists(select 1 from public.ce_accounts a where a.id=u.id)
$$;

create function public.ce_google_invite_finish(p_digest text,p_lease uuid,p_marker text,p_subject uuid,p_session uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare invitation ce_private.invites%rowtype;
begin
  select * into invitation from ce_private.invites where code_digest=p_digest for update;
  if not found or invitation.purpose<>'google' or p_lease is null or invitation.reservation_id is distinct from p_lease
    or invitation.consumed_at is not null or invitation.expires_at<=clock_timestamp()
    or invitation.reserved_until is null or invitation.reserved_until<=clock_timestamp()
    or p_marker is null or p_marker !~ '^[a-f0-9]{64}$' then return false; end if;

  perform 1 from auth.users u
    join auth.sessions s on s.user_id=u.id
    join auth.mfa_amr_claims amr on amr.session_id=s.id and amr.authentication_method='oauth'
    join auth.identities i on i.user_id=u.id and i.provider='google'
    where u.id=p_subject and s.id=p_session and (s.not_after is null or s.not_after>clock_timestamp())
      and u.raw_app_meta_data->>'ce_google_enrollment'=p_marker
      and u.email_confirmed_at is not null and lower(u.email)=invitation.email
      and lower(i.identity_data->>'email')=invitation.email and i.identity_data->'email_verified'='true'::jsonb
      and not exists(select 1 from ce_private.revoked_sessions r where r.session_id=s.id)
    for share of u,s,i;
  if not found then return false; end if;

  insert into public.ce_accounts(id,admitted_email) values(p_subject,invitation.email)
    on conflict(id) do nothing;
  if not found then return false; end if;
  update ce_private.invites set consumed_at=clock_timestamp(),reserved_until=null where code_digest=p_digest;
  return true;
end $$;

revoke all on function public.ce_google_invite_reserve(text,text,uuid), public.ce_google_invite_subject(text,uuid,text),
  public.ce_google_invite_finish(text,uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.ce_google_invite_reserve(text,text,uuid), public.ce_google_invite_subject(text,uuid,text),
  public.ce_google_invite_finish(text,uuid,text,uuid,uuid) to service_role;

commit;

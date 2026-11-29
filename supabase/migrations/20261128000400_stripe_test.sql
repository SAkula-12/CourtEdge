begin;
create table ce_private.stripe_customers (
  account_id uuid primary key references public.ce_accounts(id) on delete cascade,
  customer_id text unique check (customer_id ~ '^cus_[A-Za-z0-9]+$'),
  reserved_at timestamptz not null default now(),
  refreshed_at timestamptz,
  checkout_lease uuid,
  checkout_until timestamptz
);
alter table ce_private.stripe_customers enable row level security;
revoke all on ce_private.stripe_customers from public,anon,authenticated;

create function public.ce_stripe_customer(p_owner uuid,p_customer text default null,p_lease uuid default null)
returns text language plpgsql security definer set search_path='' as $$
begin
  if p_customer is not null then
    update ce_private.stripe_customers set customer_id=p_customer
      where account_id=p_owner and customer_id is null and checkout_lease=p_lease and checkout_until>now();
  elsif not exists(select 1 from public.ce_accounts where id=p_owner and state='active' and age_category='adult'
      and admitted_email ~ '@([a-z0-9-]+[.])*example[.]test$') then
    return null;
  end if;
  return (select customer_id from ce_private.stripe_customers where account_id=p_owner);
end $$;

create function public.ce_stripe_checkout_lease(p_owner uuid,p_lease uuid,p_release boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_release then
    update ce_private.stripe_customers set checkout_lease=null,checkout_until=null
      where account_id=p_owner and checkout_lease=p_lease;
  else
    perform 1 from public.ce_accounts where id=p_owner and state='active' and age_category='adult'
      and admitted_email ~ '@([a-z0-9-]+[.])*example[.]test$' for update;
    if not found or p_lease is null then return false; end if;
    insert into ce_private.stripe_customers(account_id) values(p_owner) on conflict(account_id) do nothing;
    update ce_private.stripe_customers set checkout_lease=p_lease,checkout_until=now()+interval '60 seconds'
      where account_id=p_owner and (checkout_until is null or checkout_until<now())
        and (customer_id is not null or reserved_at>now()-interval '23 hours');
  end if;
  return found;
end $$;

create function public.ce_stripe_delete_customer(p_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not exists (select 1 from public.ce_accounts where id=p_owner and state='deleting') then return null; end if;
  return coalesce((select jsonb_build_object('id',customer_id,'busy',coalesce(checkout_until>now(),false),
    'retryable',reserved_at>now()-interval '23 hours')
    from ce_private.stripe_customers where account_id=p_owner),'{}'::jsonb);
end $$;

create function public.ce_stripe_update(p_customer text,p_started timestamptz,p_subscription text,
  p_status text,p_label text,p_renewal timestamptz,p_cancel boolean,p_feature text,p_limit integer)
returns void language plpgsql security definer set search_path='' as $$
declare owner uuid;
begin
  update ce_private.stripe_customers set refreshed_at=p_started where customer_id=p_customer
    and (refreshed_at is null or refreshed_at<p_started) returning account_id into owner;
  if owner is null then return; end if;
  if p_subscription is null then
    update public.ce_memberships set status='canceled',renewal_at=null,cancel_at_period_end=false where account_id=owner;
  else
    insert into public.ce_memberships(account_id,status,plan_label,renewal_at,cancel_at_period_end,
      provider_customer_id,provider_subscription_id)
      values(owner,p_status,p_label,p_renewal,p_cancel,p_customer,p_subscription)
    on conflict(account_id) do update set status=excluded.status,plan_label=excluded.plan_label,
      renewal_at=excluded.renewal_at,cancel_at_period_end=excluded.cancel_at_period_end,
      provider_subscription_id=excluded.provider_subscription_id;
  end if;
  delete from public.ce_entitlements where account_id=owner;
  if p_status in ('active','trialing') and p_feature is not null and p_renewal>now() then
    insert into public.ce_entitlements(account_id,feature,valid_until,usage_limit) values(owner,p_feature,p_renewal,p_limit);
  end if;
end $$;
revoke all on function public.ce_stripe_customer(uuid,text,uuid),public.ce_stripe_checkout_lease(uuid,uuid,boolean),public.ce_stripe_delete_customer(uuid),public.ce_stripe_update(text,timestamptz,text,text,text,timestamptz,boolean,text,integer) from public,anon,authenticated;
grant execute on function public.ce_stripe_customer(uuid,text,uuid),public.ce_stripe_checkout_lease(uuid,uuid,boolean),public.ce_stripe_delete_customer(uuid),public.ce_stripe_update(text,timestamptz,text,text,text,timestamptz,boolean,text,integer) to service_role;
commit;

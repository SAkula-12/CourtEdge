begin;

-- Clear stale subscription fields and prevent entitlements for inactive accounts.
create or replace function public.ce_stripe_update(
  p_customer text,
  p_started timestamptz,
  p_subscription text,
  p_status text,
  p_label text,
  p_renewal timestamptz,
  p_cancel boolean,
  p_feature text,
  p_limit integer
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  owner_state text;
  effective_status text;
  effective_label text;
  effective_renewal timestamptz;
  effective_cancel boolean;
begin
  if p_started is null then
    raise exception 'p_started is required' using errcode = '22004';
  end if;

  select account_id into owner
    from ce_private.stripe_customers
   where customer_id = p_customer;
  if not found then return; end if;

  select state into owner_state
    from public.ce_accounts
   where id = owner
   for update;
  if not found then return; end if;

  update ce_private.stripe_customers
     set refreshed_at = p_started
   where customer_id = p_customer
     and account_id = owner
     and (refreshed_at is null or refreshed_at < p_started)
   returning account_id into owner;
  if not found then return; end if;

  if p_subscription is null then
    update public.ce_memberships
       set status = 'canceled',
           plan_label = null,
           renewal_at = null,
           cancel_at_period_end = false,
           provider_customer_id = p_customer,
           provider_subscription_id = null
     where account_id = owner;
  else
    effective_status := p_status;
    effective_label := p_label;
    effective_renewal := p_renewal;
    effective_cancel := p_cancel;
    if p_status in ('active', 'trialing')
       and (p_renewal is null or p_renewal <= now()) then
      effective_status := 'canceled';
      effective_label := null;
      effective_renewal := null;
      effective_cancel := false;
    elsif owner_state is distinct from 'active'
       and p_status in ('active', 'trialing') then
      effective_status := 'reconciliation_required';
      effective_label := null;
      effective_renewal := null;
      effective_cancel := false;
    end if;

    insert into public.ce_memberships
      (account_id, status, plan_label, renewal_at, cancel_at_period_end,
       provider_customer_id, provider_subscription_id)
    values
      (owner, effective_status, effective_label, effective_renewal, effective_cancel, p_customer, p_subscription)
    on conflict (account_id) do update set
      status = excluded.status,
      plan_label = excluded.plan_label,
      renewal_at = excluded.renewal_at,
      cancel_at_period_end = excluded.cancel_at_period_end,
      provider_customer_id = excluded.provider_customer_id,
      provider_subscription_id = excluded.provider_subscription_id;
  end if;

  delete from public.ce_entitlements where account_id = owner;
  if p_subscription is not null and owner_state = 'active'
     and effective_status in ('active', 'trialing')
     and p_feature is not null and effective_renewal > now() then
    insert into public.ce_entitlements (account_id, feature, valid_until, usage_limit)
    values (owner, p_feature, effective_renewal, p_limit);
  end if;
end $$;

revoke all on function public.ce_stripe_update(text, timestamptz, text, text, text, timestamptz, boolean, text, integer)
  from public, anon, authenticated;
grant execute on function public.ce_stripe_update(text, timestamptz, text, text, text, timestamptz, boolean, text, integer)
  to service_role;

create function public.ce_revoke_inactive_account_entitlements()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.ce_memberships
     set status = 'reconciliation_required',
         plan_label = null,
         renewal_at = null,
         cancel_at_period_end = false
   where account_id = new.id
     and status in ('active', 'trialing');

  delete from public.ce_entitlements where account_id = new.id;
  return new;
end $$;

revoke all on function public.ce_revoke_inactive_account_entitlements()
  from public, anon, authenticated;
grant execute on function public.ce_revoke_inactive_account_entitlements()
  to service_role;

create trigger ce_accounts_revoke_inactive_entitlements
  after update of state on public.ce_accounts
  for each row
  when (old.state is distinct from new.state and new.state in ('suspended', 'deleting'))
  execute function public.ce_revoke_inactive_account_entitlements();

commit;

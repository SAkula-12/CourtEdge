begin;

alter table public.ce_memberships drop constraint ce_memberships_status_check;
alter table public.ce_memberships add constraint ce_memberships_status_check
  check (status in ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused', 'incomplete', 'reconciliation_required'));

-- Multiple nonterminal subscriptions cannot identify an authoritative plan.
-- Use the same snapshot ordering as ce_stripe_update so a later refresh wins.
create function public.ce_stripe_reconciliation_conflict(p_customer text, p_started timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  update ce_private.stripe_customers
     set refreshed_at = p_started
   where customer_id = p_customer and p_started is not null
     and (refreshed_at is null or refreshed_at < p_started)
   returning account_id into owner_id;
  if owner_id is null then return; end if;

  insert into public.ce_memberships
    (account_id, status, provider_customer_id)
  values
    (owner_id, 'reconciliation_required', p_customer)
  on conflict (account_id) do update set
    status = excluded.status,
    provider_customer_id = excluded.provider_customer_id,
    provider_subscription_id = null,
    plan_label = null,
    renewal_at = null,
    cancel_at_period_end = false;

  delete from public.ce_entitlements
   where account_id = owner_id;
end $$;

revoke all on function public.ce_stripe_reconciliation_conflict(text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ce_stripe_reconciliation_conflict(text, timestamptz)
  to service_role;

commit;

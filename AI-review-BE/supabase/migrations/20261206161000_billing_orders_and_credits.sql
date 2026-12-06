-- Billing, Plan Upgrades & Credit Top-up Ledger (PayOS + Polar Sandbox/Production)
--
-- Security model:
--   * Authenticated users can only SELECT their own billing account, orders, and ledger rows.
--   * All balance mutations and order fulfillments go through server-side service_role / RPCs
--     with row-level locking (FOR UPDATE) and UNIQUE(order_id) idempotency protection.

create table if not exists public.billing_accounts (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  plan_id         text not null default 'free' check (char_length(plan_id) between 1 and 40),
  plan_status     text not null default 'active' check (plan_status in ('active', 'past_due', 'cancelled')),
  plan_expires_at timestamptz,
  plan_credits    integer not null default 2500 check (plan_credits >= 0),
  topup_credits   integer not null default 0 check (topup_credits >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger billing_accounts_set_updated_at
  before update on public.billing_accounts
  for each row
  execute function public.set_updated_at();

create table if not exists public.payment_orders (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  order_code       bigint not null unique,
  provider         text not null check (provider in ('payos', 'polar')),
  mode             text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  provider_ref     text,
  kind             text not null check (kind in ('plan_upgrade', 'credit_pack')),
  item_id          text not null check (char_length(item_id) between 1 and 64),
  item_name        text not null check (char_length(item_name) between 1 and 120),
  amount           integer not null check (amount > 0),
  currency         text not null check (currency in ('VND', 'USD')),
  credits_to_grant integer not null check (credits_to_grant > 0),
  status           text not null default 'pending'
                   check (status in ('pending', 'paid', 'cancelled', 'expired', 'failed')),
  checkout_url     text,
  qr_code          text,
  raw_webhook      jsonb,
  paid_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists payment_orders_user_created_idx
  on public.payment_orders (user_id, created_at desc);

create index if not exists payment_orders_provider_ref_idx
  on public.payment_orders (provider, provider_ref)
  where provider_ref is not null;

create trigger payment_orders_set_updated_at
  before update on public.payment_orders
  for each row
  execute function public.set_updated_at();

create table if not exists public.credit_ledger (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  order_id      uuid unique references public.payment_orders (id) on delete set null,
  delta         integer not null check (delta <> 0),
  bucket        text not null default 'topup' check (bucket in ('plan', 'topup', 'mixed')),
  reason        text not null check (char_length(reason) between 1 and 200),
  balance_after integer not null check (balance_after >= 0),
  created_at    timestamptz not null default now()
);

create index if not exists credit_ledger_user_created_idx
  on public.credit_ledger (user_id, created_at desc);

-- Row Level Security
alter table public.billing_accounts enable row level security;
alter table public.payment_orders enable row level security;
alter table public.credit_ledger enable row level security;

create policy billing_accounts_owner_select
  on public.billing_accounts for select to authenticated
  using (user_id = auth.uid());

create policy payment_orders_owner_select
  on public.payment_orders for select to authenticated
  using (user_id = auth.uid());

create policy credit_ledger_owner_select
  on public.credit_ledger for select to authenticated
  using (user_id = auth.uid());

-- Atomic & idempotent fulfillment RPC (service_role only)
create or replace function public.fulfill_payment_order(
  p_order_id uuid,
  p_provider_ref text default null,
  p_raw_webhook jsonb default null
)
returns table (
  fulfilled boolean,
  already_paid boolean,
  new_plan_id text,
  total_credits integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders%rowtype;
  v_acct  public.billing_accounts%rowtype;
  v_total integer;
  v_bucket text;
begin
  select * into v_order
  from public.payment_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'payment_order % not found', p_order_id;
  end if;

  if v_order.status = 'paid' then
    select * into v_acct from public.billing_accounts where user_id = v_order.user_id;
    return query select false, true, coalesce(v_acct.plan_id, 'free'),
      coalesce(v_acct.plan_credits, 0) + coalesce(v_acct.topup_credits, 0);
    return;
  end if;

  insert into public.billing_accounts (user_id)
  values (v_order.user_id)
  on conflict (user_id) do nothing;

  select * into v_acct
  from public.billing_accounts
  where user_id = v_order.user_id
  for update;

  if v_order.kind = 'plan_upgrade' then
    v_acct.plan_id := v_order.item_id;
    v_acct.plan_status := 'active';
    v_acct.plan_expires_at := now() + interval '30 days';
    v_acct.plan_credits := v_acct.plan_credits + v_order.credits_to_grant;
    v_bucket := 'plan';
  else
    v_acct.topup_credits := v_acct.topup_credits + v_order.credits_to_grant;
    v_bucket := 'topup';
  end if;

  v_total := v_acct.plan_credits + v_acct.topup_credits;

  update public.billing_accounts
  set plan_id = v_acct.plan_id,
      plan_status = v_acct.plan_status,
      plan_expires_at = v_acct.plan_expires_at,
      plan_credits = v_acct.plan_credits,
      topup_credits = v_acct.topup_credits
  where user_id = v_order.user_id;

  update public.payment_orders
  set status = 'paid',
      provider_ref = coalesce(p_provider_ref, provider_ref),
      raw_webhook = coalesce(p_raw_webhook, raw_webhook),
      paid_at = now()
  where id = v_order.id;

  insert into public.credit_ledger (user_id, order_id, delta, bucket, reason, balance_after)
  values (
    v_order.user_id,
    v_order.id,
    v_order.credits_to_grant,
    v_bucket,
    case when v_order.kind = 'plan_upgrade'
      then 'Nâng gói ' || v_order.item_name || ' (' || upper(v_order.provider) || ')'
      else 'Mua ' || v_order.item_name || ' (' || upper(v_order.provider) || ')'
    end,
    v_total
  )
  on conflict (order_id) do nothing;

  return query select true, false, v_acct.plan_id, v_total;
end;
$$;

revoke all on function public.fulfill_payment_order(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.fulfill_payment_order(uuid, text, jsonb) to service_role;

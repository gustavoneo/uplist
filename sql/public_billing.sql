-- ============================================================================
-- UpLIST: Página Pública de Cobrança (/assinatura/$token) e Histórico de Renovações
-- Script idempotente e não destrutivo. Execute no SQL Editor do Supabase.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Adiciona public_token único e contador de renovações em app_subscriptions
alter table public.app_subscriptions
  add column if not exists public_token text,
  add column if not exists renewal_count integer not null default 0;

-- Permite status 'cancelled' além dos existentes
do $$
begin
  alter table public.app_subscriptions drop constraint if exists app_subscriptions_status_check;
  alter table public.app_subscriptions
    add constraint app_subscriptions_status_check
    check (status in ('trial', 'active', 'expired', 'blocked', 'pending', 'cancelled'));
exception when undefined_table then
  null;
end $$;

-- Gera public_token criptográfico para todas as assinaturas já existentes que ainda não possuem
update public.app_subscriptions
set public_token = encode(gen_random_bytes(24), 'hex')
where public_token is null or btrim(public_token) = '';

create unique index if not exists idx_app_subscriptions_public_token
  on public.app_subscriptions (public_token)
  where public_token is not null;

-- 2. Campos opcionais de período nos pagamentos para rastreio completo
alter table public.app_subscription_payments
  add column if not exists period_start timestamptz,
  add column if not exists period_end timestamptz;

-- 3. Tabela de histórico de renovações (período de -> até + data do pagamento)
create table if not exists public.app_subscription_renewals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_id uuid references public.app_subscription_payments(id) on delete set null,
  plan_id text not null,
  plan_name text not null,
  amount_cents integer not null default 0 check (amount_cents >= 0),
  period_start timestamptz not null,
  period_end timestamptz not null,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_app_sub_renewals_user_paid
  on public.app_subscription_renewals (user_id, paid_at desc);

alter table public.app_subscription_renewals enable row level security;
-- Acesso exclusivo via servidor (service_role), consultado somente pelo public_token validado.

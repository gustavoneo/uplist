-- ============================================================================
-- UpLIST: Controle Local de Assinaturas, Pagamentos Pix, WhatsApp e Backups
-- Script idempotente e não destrutivo — preserva todos os cadastros existentes.
-- Execute no SQL Editor do Supabase quando desejar ativar as tabelas dedicadas.
-- ============================================================================

-- 1. Tabela de assinaturas/licenças locais
create table if not exists public.app_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_id text not null default 'trial'
    check (plan_id in ('trial', 'start', 'pro', 'master', 'colaborador', 'legacy')),
  plan_name text not null default 'Teste grátis',
  status text not null default 'trial'
    check (status in ('trial', 'active', 'expired', 'blocked', 'pending')),
  amount_cents integer not null default 0 check (amount_cents >= 0),
  expires_at timestamptz,
  paid_until timestamptz,
  last_payment_at timestamptz,
  renewals_enabled boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_subscriptions_status on public.app_subscriptions (status);
create index if not exists idx_app_subscriptions_expires_at on public.app_subscriptions (expires_at);

alter table public.app_subscriptions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'app_subscriptions' and policyname = 'app_subscriptions_select_own'
  ) then
    create policy app_subscriptions_select_own
      on public.app_subscriptions
      for select
      to authenticated
      using (auth.uid() = user_id);
  end if;
end $$;

-- 2. Tabela de cobranças Pix (FastDePix)
create table if not exists public.app_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text unique,
  provider text not null default 'fastdepix',
  provider_tx_id text unique,
  plan_id text not null
    check (plan_id in ('start', 'pro', 'master', 'colaborador')),
  plan_name text not null,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'expired', 'cancelled', 'refunded')),
  qr_code text,
  qr_code_text text,
  expires_at timestamptz,
  paid_at timestamptz,
  settled_at timestamptz,
  end_to_end_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_sub_payments_user_created
  on public.app_subscription_payments (user_id, created_at desc);
create index if not exists idx_app_sub_payments_status
  on public.app_subscription_payments (status);

alter table public.app_subscription_payments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'app_subscription_payments' and policyname = 'app_sub_payments_select_own'
  ) then
    create policy app_sub_payments_select_own
      on public.app_subscription_payments
      for select
      to authenticated
      using (auth.uid() = user_id);
  end if;
end $$;

-- 3. Tabela de verificação de WhatsApp local (OTP via Evolution API)
create table if not exists public.phone_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.phone_verifications enable row level security;
-- Sem policy de escrita/leitura para authenticated: acessada apenas no servidor via service_role.

-- 4. Tabela de backups na nuvem dentro do próprio Supabase
create table if not exists public.app_cloud_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_cloud_backups enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'app_cloud_backups' and policyname = 'app_cloud_backups_own'
  ) then
    create policy app_cloud_backups_own
      on public.app_cloud_backups
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-- 5. Migração não destrutiva das contas já existentes em profiles
insert into public.app_subscriptions (
  user_id,
  plan_id,
  plan_name,
  status,
  amount_cents,
  expires_at,
  paid_until,
  renewals_enabled
)
select
  p.id as user_id,
  case
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%colaborador%' then 'colaborador'
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%master%' then 'master'
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%pro%' then 'pro'
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%start%' then 'start'
    when p.paid_until is not null or p.license_cache->>'paid_until' is not null then 'legacy'
    when p.trial_ends_at is not null then 'trial'
    else 'legacy'
  end as plan_id,
  coalesce(
    nullif(p.license_cache->>'plan_name', ''),
    case when p.paid_until is not null then 'UpLIST Mensal' else 'Teste grátis' end
  ) as plan_name,
  case
    when p.license_cache->>'status' in ('blocked', 'suspended') then 'blocked'
    when coalesce(
      nullif(p.license_cache->>'paid_until', '')::timestamptz,
      nullif(p.license_cache->>'expires_at', '')::timestamptz,
      p.paid_until,
      p.trial_ends_at
    ) is not null and coalesce(
      nullif(p.license_cache->>'paid_until', '')::timestamptz,
      nullif(p.license_cache->>'expires_at', '')::timestamptz,
      p.paid_until,
      p.trial_ends_at
    ) <= now() then 'expired'
    when p.paid_until is not null or nullif(p.license_cache->>'paid_until', '') is not null then 'active'
    when p.trial_ends_at is not null then 'trial'
    else 'active'
  end as status,
  case
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%colaborador%' then 990
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%master%' then 9990
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%pro%' then 5990
    when lower(coalesce(p.license_cache->>'plan_name', '')) like '%start%' then 2990
    else 2990
  end as amount_cents,
  coalesce(
    nullif(p.license_cache->>'paid_until', '')::timestamptz,
    nullif(p.license_cache->>'expires_at', '')::timestamptz,
    p.paid_until,
    p.trial_ends_at
  ) as expires_at,
  coalesce(
    nullif(p.license_cache->>'paid_until', '')::timestamptz,
    p.paid_until
  ) as paid_until,
  true as renewals_enabled
from public.profiles p
where p.license_token is not null
   or p.paid_until is not null
   or p.trial_ends_at is not null
   or p.license_cache is not null
on conflict (user_id) do nothing;

-- 6. Pré-cadastro por e-mail (para clientes migrados que ainda vão fazer o 1º login)
create table if not exists public.app_pending_subscriptions (
  email text primary key,
  full_name text,
  phone text,
  plan_id text not null
    check (plan_id in ('trial', 'start', 'pro', 'master', 'colaborador', 'legacy')),
  plan_name text not null,
  status text not null default 'active'
    check (status in ('trial', 'active', 'expired', 'blocked', 'pending')),
  amount_cents integer not null default 0 check (amount_cents >= 0),
  expires_at timestamptz not null,
  renewals_enabled boolean not null default true,
  notes text,
  claimed_user_id uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_pending_subscriptions enable row level security;
-- Acessada apenas pelo servidor via service_role.

-- 7. Cadastro dos 4 clientes ativos migrados da Forgent
do $$
declare
  rec record;
  v_user_id uuid;
  v_now timestamptz := now();
begin
  for rec in
    select * from (
      values
        ('daytechsuporte@gmail.com', 'Daytec Suporte 1', '13997772698', 'pro',         'UpLIST Pro',         5990, '2027-01-13T23:59:59-03:00'::timestamptz, 'Daytec Suporte 1 · migrado da Forgent'),
        ('julio198144@gmail.com',    'Julio Batista',    '6299589616',  'start',       'UpLIST Start',       2990, '2027-01-15T23:59:59-03:00'::timestamptz, 'Julio Batista · migrado da Forgent'),
        ('streambox0318@gmail.com',  'Stream Box',       '13982174331', 'colaborador', 'UpLIST Colaborador',  990, '2027-02-06T23:59:59-03:00'::timestamptz, 'Stream Box · migrado da Forgent'),
        ('gustavoneo@gmail.com',     'Gustavo Pacheco',  '21971456328', 'master',      'UpLIST Master',      9990, '2099-12-31T23:59:59-03:00'::timestamptz, 'Gustavo Pacheco · conta do dono')
    ) as t(email, full_name, phone, plan_id, plan_name, amount_cents, expires_at, notes)
  loop
    select u.id into v_user_id
    from auth.users u
    where lower(u.email) = lower(rec.email)
    limit 1;

    if v_user_id is not null then
      -- Garante o profile atualizado com WhatsApp confirmado
      insert into public.profiles (id, email, phone, phone_verified_at, plan_status, paid_until, license_checked_at)
      values (v_user_id, rec.email, rec.phone, v_now, 'active', rec.expires_at, v_now)
      on conflict (id) do update set
        email = coalesce(public.profiles.email, excluded.email),
        phone = excluded.phone,
        phone_verified_at = coalesce(public.profiles.phone_verified_at, v_now),
        plan_status = 'active',
        paid_until = excluded.paid_until,
        license_checked_at = v_now,
        license_cache = jsonb_build_object(
          'valid', true,
          'allowed', true,
          'status', 'active',
          'plan_id', rec.plan_id,
          'plan_name', rec.plan_name,
          'amount_cents', rec.amount_cents,
          'expires_at', rec.expires_at,
          'paid_until', rec.expires_at,
          'client_renewals_enabled', true,
          'message', ''
        );

      -- Ativa a assinatura local definitiva
      insert into public.app_subscriptions (
        user_id, plan_id, plan_name, status, amount_cents,
        expires_at, paid_until, last_payment_at, renewals_enabled, notes, updated_at
      )
      values (
        v_user_id, rec.plan_id, rec.plan_name, 'active', rec.amount_cents,
        rec.expires_at, rec.expires_at, v_now, true, rec.notes, v_now
      )
      on conflict (user_id) do update set
        plan_id = excluded.plan_id,
        plan_name = excluded.plan_name,
        status = 'active',
        amount_cents = excluded.amount_cents,
        expires_at = excluded.expires_at,
        paid_until = excluded.paid_until,
        last_payment_at = coalesce(public.app_subscriptions.last_payment_at, v_now),
        renewals_enabled = true,
        notes = excluded.notes,
        updated_at = v_now;
    else
      -- Caso ainda não exista login em auth.users, pré-cadastra para ativação automática no 1º acesso
      insert into public.app_pending_subscriptions (
        email, full_name, phone, plan_id, plan_name, status,
        amount_cents, expires_at, renewals_enabled, notes, updated_at
      )
      values (
        lower(rec.email), rec.full_name, rec.phone, rec.plan_id, rec.plan_name, 'active',
        rec.amount_cents, rec.expires_at, true, rec.notes, v_now
      )
      on conflict (email) do update set
        full_name = excluded.full_name,
        phone = excluded.phone,
        plan_id = excluded.plan_id,
        plan_name = excluded.plan_name,
        status = 'active',
        amount_cents = excluded.amount_cents,
        expires_at = excluded.expires_at,
        renewals_enabled = true,
        notes = excluded.notes,
        updated_at = v_now;
    end if;
  end loop;
end $$;


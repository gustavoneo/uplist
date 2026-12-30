-- ============================================================================
-- UpLIST: Configurações do ntfy (uplist-vendas-apps) no painel administrativo
-- Script idempotente e não destrutivo. Execute no SQL Editor do Supabase.
-- ============================================================================

create table if not exists public.app_ntfy_settings (
  id boolean primary key default true check (id = true),
  config jsonb not null default '{
    "enabled": true,
    "serverUrl": "https://ntfy.sh",
    "topic": "uplist-vendas-apps",
    "events": {
      "paymentApproved": true,
      "newSignup": true,
      "manualRenewal": true,
      "paymentError": true
    }
  }'::jsonb,
  last_status jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.app_ntfy_settings enable row level security;
-- Sem policies públicas: acesso exclusivo pelo servidor (service_role) após validação de permissão Owner.

insert into public.app_ntfy_settings (id, config)
values (
  true,
  '{
    "enabled": true,
    "serverUrl": "https://ntfy.sh",
    "topic": "uplist-vendas-apps",
    "events": {
      "paymentApproved": true,
      "newSignup": true,
      "manualRenewal": true,
      "paymentError": true
    }
  }'::jsonb
)
on conflict (id) do nothing;

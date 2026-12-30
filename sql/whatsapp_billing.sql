-- ============================================================================
-- UpLIST: Tabelas de Cobranças e Lembretes pelo WhatsApp (Evolution API)
-- Script idempotente e não destrutivo. Execute no SQL Editor do Supabase.
-- ============================================================================

-- 1. Configurações gerais e modelos de mensagem (acesso exclusivo via servidor/Owner)
create table if not exists public.app_whatsapp_settings (
  id boolean primary key default true check (id = true),
  config jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.app_whatsapp_settings enable row level security;
-- Sem policy pública: leitura e escrita exclusivamente via service_role após assertMaster.

-- 2. Histórico de envios e marcações do agendador (nunca grava base64 de imagem)
create table if not exists public.app_whatsapp_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  customer_name text,
  phone text,
  mode text not null default 'auto'
    check (mode in ('auto', 'manual', 'teste', 'confirmacao')),
  template_key text
    check (template_key is null or template_key in ('before', 'today', 'expired', 'renewed')),
  provider_used text not null default 'link'
    check (provider_used in ('link', 'botao')),
  status text not null
    check (status in ('sent', 'failed', 'skipped', 'offline', 'daily_check')),
  preview text not null default '',
  error text,
  has_image boolean not null default false,
  brt_day text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_wa_logs_created_at
  on public.app_whatsapp_logs (created_at desc);
create index if not exists idx_app_wa_logs_brt_day_status
  on public.app_whatsapp_logs (brt_day, status);
create index if not exists idx_app_wa_logs_user_day
  on public.app_whatsapp_logs (user_id, brt_day);

alter table public.app_whatsapp_logs enable row level security;
-- Sem policy pública: leitura e escrita exclusivamente via service_role após assertMaster.

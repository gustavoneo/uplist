-- ============================================================================
-- UpLIST: Cadastro dos 4 clientes ativos migrados da Forgent
-- Execute no SQL Editor do Supabase (requer sql/local_subscriptions.sql já rodado).
-- ============================================================================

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

-- Conferência rápida dos 4 clientes
select
  p.email,
  p.phone,
  s.plan_name,
  s.status,
  (s.amount_cents / 100.0) as valor_brl,
  s.expires_at
from public.app_subscriptions s
join public.profiles p on p.id = s.user_id
where lower(p.email) in (
  'daytechsuporte@gmail.com',
  'julio198144@gmail.com',
  'streambox0318@gmail.com',
  'gustavoneo@gmail.com'
)
order by p.email;

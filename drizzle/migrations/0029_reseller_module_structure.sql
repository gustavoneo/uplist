CREATE TABLE public.reseller_masters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.reseller_credit_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL UNIQUE REFERENCES public.reseller_masters(id),
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.reseller_credit_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL REFERENCES public.reseller_masters(id),
  credits_count integer NOT NULL CHECK (credits_count > 0),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','cancelled')),
  payment_provider text,
  external_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE TABLE public.reseller_credit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL REFERENCES public.reseller_masters(id),
  amount integer NOT NULL CHECK (amount <> 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  operation text NOT NULL CHECK (operation IN ('purchase','activation','renewal','adjustment')),
  description text,
  reference_id text,
  request_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reseller_credit_tx_purchase_once ON public.reseller_credit_transactions (reference_id) WHERE operation = 'purchase';
CREATE INDEX reseller_credit_tx_master ON public.reseller_credit_transactions (master_id, created_at DESC);
CREATE TABLE public.reseller_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL UNIQUE,
  master_id uuid NOT NULL REFERENCES public.reseller_masters(id),
  plan text NOT NULL DEFAULT 'start' CHECK (plan IN ('start','pro','master')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','expired')),
  valid_until timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reseller_accounts_master ON public.reseller_accounts (master_id);

GRANT SELECT, INSERT, UPDATE ON public.reseller_masters TO authenticated;
GRANT SELECT ON public.reseller_credit_wallets, public.reseller_credit_orders, public.reseller_credit_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reseller_accounts TO authenticated;
GRANT ALL ON public.reseller_masters, public.reseller_credit_wallets, public.reseller_credit_orders, public.reseller_credit_transactions, public.reseller_accounts TO service_role;

ALTER TABLE public.reseller_masters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_credit_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reseller_accounts ENABLE ROW LEVEL SECURITY;

-- Commercial identity of the caller (any status), never derived from user_roles.
CREATE OR REPLACE FUNCTION public.reseller_own_master_id()
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id FROM public.reseller_masters WHERE user_id = auth.uid() $$;
CREATE OR REPLACE FUNCTION public.reseller_active_master_id()
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id FROM public.reseller_masters WHERE user_id = auth.uid() AND status = 'active' $$;

CREATE POLICY "Owner or self read masters" ON public.reseller_masters FOR SELECT TO authenticated USING (public.is_uplist_owner() OR user_id = auth.uid());
CREATE POLICY "Owner creates masters" ON public.reseller_masters FOR INSERT TO authenticated WITH CHECK (public.is_uplist_owner());
CREATE POLICY "Owner updates masters" ON public.reseller_masters FOR UPDATE TO authenticated USING (public.is_uplist_owner()) WITH CHECK (public.is_uplist_owner());
CREATE POLICY "Owner or own wallet read" ON public.reseller_credit_wallets FOR SELECT TO authenticated USING (public.is_uplist_owner() OR master_id = public.reseller_own_master_id());
CREATE POLICY "Owner or own orders read" ON public.reseller_credit_orders FOR SELECT TO authenticated USING (public.is_uplist_owner() OR master_id = public.reseller_own_master_id());
CREATE POLICY "Owner or own statement read" ON public.reseller_credit_transactions FOR SELECT TO authenticated USING (public.is_uplist_owner() OR master_id = public.reseller_own_master_id());
CREATE POLICY "Owner, master or self read resellers" ON public.reseller_accounts FOR SELECT TO authenticated USING (public.is_uplist_owner() OR master_id = public.reseller_own_master_id() OR reseller_id = auth.uid());
CREATE POLICY "Owner or active master creates resellers" ON public.reseller_accounts FOR INSERT TO authenticated WITH CHECK (public.is_uplist_owner() OR master_id = public.reseller_active_master_id());
CREATE POLICY "Owner or active master updates resellers" ON public.reseller_accounts FOR UPDATE TO authenticated USING (public.is_uplist_owner() OR master_id = public.reseller_active_master_id()) WITH CHECK (public.is_uplist_owner() OR master_id = public.reseller_active_master_id());

CREATE OR REPLACE FUNCTION public.reseller_master_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF EXISTS (SELECT 1 FROM public.reseller_accounts WHERE reseller_id = NEW.user_id) THEN RAISE EXCEPTION 'Este usuário já é um revendedor.'; END IF;
  NEW.created_by := coalesce(auth.uid(), NEW.created_by);
 ELSE
  NEW.user_id := OLD.user_id; NEW.created_by := OLD.created_by; NEW.created_at := OLD.created_at;
 END IF;
 NEW.updated_at := now();
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_master_guard BEFORE INSERT OR UPDATE ON public.reseller_masters FOR EACH ROW EXECUTE FUNCTION public.reseller_master_guard();

CREATE OR REPLACE FUNCTION public.reseller_master_wallet()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN INSERT INTO public.reseller_credit_wallets(master_id) VALUES (NEW.id); RETURN NEW; END $$;
CREATE TRIGGER reseller_master_wallet AFTER INSERT ON public.reseller_masters FOR EACH ROW EXECUTE FUNCTION public.reseller_master_wallet();

-- Masters may create resellers and edit notes only; status/validity/plan/ownership change only via the owner or the credit function.
CREATE OR REPLACE FUNCTION public.reseller_account_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE privileged boolean := coalesce(public.is_uplist_owner(), false) OR coalesce(current_setting('uplist.reseller_credit_op', true), '') = 'on';
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF NEW.reseller_id = auth.uid() OR EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id = NEW.reseller_id) THEN RAISE EXCEPTION 'Um Master não pode ser cadastrado como revendedor.'; END IF;
  IF NOT privileged THEN NEW.status := 'pending'; NEW.valid_until := NULL; END IF;
  NEW.created_at := now();
 ELSE
  NEW.reseller_id := OLD.reseller_id; NEW.created_at := OLD.created_at;
  IF NOT privileged THEN NEW.master_id := OLD.master_id; NEW.status := OLD.status; NEW.valid_until := OLD.valid_until; NEW.plan := OLD.plan; END IF;
 END IF;
 NEW.updated_at := now();
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_account_guard BEFORE INSERT OR UPDATE ON public.reseller_accounts FOR EACH ROW EXECUTE FUNCTION public.reseller_account_guard();

CREATE OR REPLACE FUNCTION public.reseller_plan_cost(_plan text)
 RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT CASE _plan WHEN 'start' THEN 1 WHEN 'pro' THEN 2 WHEN 'master' THEN 3 END $$;

-- Activate/renew a reseller for 30 days, debiting the caller's own wallet once per request_id.
CREATE OR REPLACE FUNCTION public.reseller_activate(_account_id uuid, _plan text, _request_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE mid uuid; acc public.reseller_accounts%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE; cost integer := public.reseller_plan_cost(_plan); prior public.reseller_credit_transactions%ROWTYPE; op text; until timestamptz;
BEGIN
 IF auth.uid() IS NULL OR _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 IF cost IS NULL THEN RAISE EXCEPTION 'Plano inválido.'; END IF;
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id = auth.uid() AND status = 'active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id = mid FOR UPDATE;
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id = _request_id;
 IF FOUND THEN
  IF prior.master_id <> mid OR prior.reference_id <> _account_id::text THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
  SELECT * INTO acc FROM public.reseller_accounts WHERE id = _account_id;
  RETURN jsonb_build_object('duplicate', true, 'balance', prior.balance_after, 'valid_until', acc.valid_until);
 END IF;
 SELECT * INTO acc FROM public.reseller_accounts WHERE id = _account_id AND master_id = mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Revendedor não pertence a este Master.'; END IF;
 IF acc.status = 'suspended' THEN RAISE EXCEPTION 'Revendedor suspenso.'; END IF;
 IF w.balance < cost THEN RAISE EXCEPTION 'Créditos insuficientes.'; END IF;
 op := CASE WHEN acc.valid_until IS NULL THEN 'activation' ELSE 'renewal' END;
 until := greatest(coalesce(acc.valid_until, now()), now()) + interval '30 days';
 UPDATE public.reseller_credit_wallets SET balance = balance - cost, updated_at = now() WHERE id = w.id;
 INSERT INTO public.reseller_credit_transactions(master_id, amount, balance_after, operation, description, reference_id, request_id)
  VALUES (mid, -cost, w.balance - cost, op, 'Plano ' || _plan || ' · 30 dias', _account_id::text, _request_id);
 PERFORM set_config('uplist.reseller_credit_op', 'on', true);
 UPDATE public.reseller_accounts SET plan = _plan, status = 'active', valid_until = until WHERE id = acc.id;
 PERFORM set_config('uplist.reseller_credit_op', 'off', true);
 RETURN jsonb_build_object('duplicate', false, 'balance', w.balance - cost, 'valid_until', until);
END $$;

-- Owner-only manual credit adjustment, idempotent by request_id.
CREATE OR REPLACE FUNCTION public.reseller_adjust_credits(_master_id uuid, _amount integer, _description text, _request_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE w public.reseller_credit_wallets%ROWTYPE; prior integer;
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 IF _request_id IS NULL OR coalesce(_amount, 0) = 0 THEN RAISE EXCEPTION 'Ajuste inválido.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id = _master_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master não encontrado.'; END IF;
 SELECT balance_after INTO prior FROM public.reseller_credit_transactions WHERE request_id = _request_id;
 IF FOUND THEN RETURN prior; END IF;
 IF w.balance + _amount < 0 THEN RAISE EXCEPTION 'Saldo não pode ficar negativo.'; END IF;
 UPDATE public.reseller_credit_wallets SET balance = balance + _amount, updated_at = now() WHERE id = w.id;
 INSERT INTO public.reseller_credit_transactions(master_id, amount, balance_after, operation, description, request_id)
  VALUES (_master_id, _amount, w.balance + _amount, 'adjustment', _description, _request_id);
 RETURN w.balance + _amount;
END $$;

-- Credits a paid order exactly once (future webhook / owner confirmation).
CREATE OR REPLACE FUNCTION public.reseller_confirm_order(_order_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE o public.reseller_credit_orders%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE;
BEGIN
 IF NOT (public.is_uplist_owner() OR current_user = 'service_role') THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 SELECT * INTO o FROM public.reseller_credit_orders WHERE id = _order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id = o.master_id FOR UPDATE;
 IF o.status = 'paid' THEN RETURN w.balance; END IF;
 IF o.status <> 'pending' THEN RAISE EXCEPTION 'Pedido cancelado.'; END IF;
 UPDATE public.reseller_credit_orders SET status = 'paid', paid_at = now() WHERE id = o.id;
 UPDATE public.reseller_credit_wallets SET balance = balance + o.credits_count, updated_at = now() WHERE id = w.id;
 INSERT INTO public.reseller_credit_transactions(master_id, amount, balance_after, operation, description, reference_id)
  VALUES (o.master_id, o.credits_count, w.balance + o.credits_count, 'purchase', o.credits_count || ' créditos', o.id::text);
 RETURN w.balance + o.credits_count;
END $$;

REVOKE ALL ON FUNCTION public.reseller_activate(uuid, text, uuid), public.reseller_adjust_credits(uuid, integer, text, uuid), public.reseller_confirm_order(uuid), public.reseller_own_master_id(), public.reseller_active_master_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_activate(uuid, text, uuid), public.reseller_adjust_credits(uuid, integer, text, uuid), public.reseller_own_master_id(), public.reseller_active_master_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_confirm_order(uuid) TO authenticated, service_role;
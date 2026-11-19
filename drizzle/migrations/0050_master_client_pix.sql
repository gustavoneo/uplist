CREATE TABLE public.reseller_master_pix_settings(
 master_id uuid PRIMARY KEY REFERENCES public.reseller_masters(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 price_start_cents integer CHECK (price_start_cents IS NULL OR price_start_cents BETWEEN 100 AND 10000000),
 price_pro_cents integer CHECK (price_pro_cents IS NULL OR price_pro_cents BETWEEN 100 AND 10000000),
 price_master_cents integer CHECK (price_master_cents IS NULL OR price_master_cents BETWEEN 100 AND 10000000),
 token_ciphertext text,
 token_hint text,
 updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT(master_id,enabled,price_start_cents,price_pro_cents,price_master_cents,token_hint,updated_at) ON public.reseller_master_pix_settings TO authenticated;
GRANT ALL ON public.reseller_master_pix_settings TO service_role;
ALTER TABLE public.reseller_master_pix_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "master reads own pix settings" ON public.reseller_master_pix_settings FOR SELECT TO authenticated USING (master_id=public.reseller_own_master_id());

CREATE TABLE public.reseller_client_pix_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 master_id uuid NOT NULL REFERENCES public.reseller_masters(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES public.reseller_accounts(id) ON DELETE CASCADE,
 client_id uuid NOT NULL,
 plan text NOT NULL CHECK (plan IN ('start','pro','master')),
 amount_cents integer NOT NULL CHECK (amount_cents>0),
 request_id uuid NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','paid_unfulfilled','cancelled')),
 external_id text UNIQUE,
 pix_code text,
 pix_expires_at timestamptz NOT NULL,
 result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_at timestamptz);
CREATE INDEX reseller_client_pix_orders_client ON public.reseller_client_pix_orders(client_id,created_at DESC);
CREATE INDEX reseller_client_pix_orders_master ON public.reseller_client_pix_orders(master_id,created_at DESC);
GRANT SELECT ON public.reseller_client_pix_orders TO authenticated;
GRANT ALL ON public.reseller_client_pix_orders TO service_role;
ALTER TABLE public.reseller_client_pix_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "client or master reads pix orders" ON public.reseller_client_pix_orders FOR SELECT TO authenticated USING (client_id=auth.uid() OR master_id=public.reseller_own_master_id());

CREATE OR REPLACE FUNCTION public.reseller_plan_charge(_acc public.reseller_accounts,_plan text) RETURNS integer LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE t integer:=public.reseller_plan_cost(_plan); c integer;
BEGIN
 IF t IS NULL THEN RETURN NULL; END IF;
 IF _acc.status='active' AND _acc.valid_until>now() THEN
  c:=public.reseller_plan_cost(_acc.plan);
  IF t<c THEN RETURN NULL; END IF;
  IF t>c THEN RETURN t-c; END IF;
 END IF;
 RETURN t;
END $$;
REVOKE ALL ON FUNCTION public.reseller_plan_charge(public.reseller_accounts,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.reseller_activate_for_master(_mid uuid,_account_id uuid,_plan text,_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE acc public.reseller_accounts%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE; cost integer; op text; until timestamptz; prior public.reseller_credit_transactions%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.reseller_masters WHERE id=_mid AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master inativo.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=_mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id=_request_id;
 IF FOUND THEN RETURN jsonb_build_object('duplicate',true,'balance',prior.balance_after,'valid_until',prior.resulting_valid_until); END IF;
 SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=_mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente não pertence a este Master.'; END IF;
 IF acc.status='suspended' THEN RAISE EXCEPTION 'Cliente suspenso.'; END IF;
 cost:=public.reseller_plan_charge(acc,_plan);
 IF cost IS NULL THEN RAISE EXCEPTION 'Plano inválido para esta conta.'; END IF;
 op:=CASE WHEN acc.valid_until IS NULL THEN 'activation' ELSE 'renewal' END;
 until:=greatest(coalesce(acc.valid_until,now()),now())+interval '30 days';
 IF acc.status='active' AND acc.valid_until>now() AND public.reseller_plan_cost(_plan)>public.reseller_plan_cost(acc.plan) THEN op:='upgrade'; until:=acc.valid_until; END IF;
 IF w.balance<cost THEN RAISE EXCEPTION 'Créditos insuficientes.'; END IF;
 UPDATE public.reseller_credit_wallets SET balance=balance-cost,updated_at=now() WHERE id=w.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id,request_id,requested_plan,resulting_valid_until) VALUES(_mid,-cost,w.balance-cost,op,CASE WHEN op='upgrade' THEN 'Pix do cliente · upgrade '||acc.plan||' → '||_plan ELSE 'Pix do cliente · plano '||_plan||' · 30 dias' END,_account_id::text,_request_id,_plan,until);
 PERFORM set_config('uplist.reseller_credit_op','on',true);
 UPDATE public.reseller_accounts SET plan=_plan,status='active',valid_until=until WHERE id=acc.id;
 PERFORM set_config('uplist.reseller_credit_op','off',true);
 RETURN jsonb_build_object('duplicate',false,'balance',w.balance-cost,'valid_until',until,'operation',op,'cost',cost);
END $$;
REVOKE ALL ON FUNCTION public.reseller_activate_for_master(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.reseller_client_pix_options() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; m public.reseller_masters%ROWTYPE; s public.reseller_master_pix_settings%ROWTYPE; bal integer; plans jsonb:='[]'; p text; price integer; cost integer; pending jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE id=a.master_id;
 SELECT * INTO s FROM public.reseller_master_pix_settings WHERE master_id=a.master_id;
 SELECT balance INTO bal FROM public.reseller_credit_wallets WHERE master_id=a.master_id;
 FOREACH p IN ARRAY ARRAY['start','pro','master'] LOOP
  price:=CASE p WHEN 'start' THEN s.price_start_cents WHEN 'pro' THEN s.price_pro_cents ELSE s.price_master_cents END;
  cost:=public.reseller_plan_charge(a,p);
  plans:=plans||jsonb_build_object('plan',p,'price_cents',price,'available',coalesce(s.enabled,false) AND s.token_ciphertext IS NOT NULL AND price IS NOT NULL AND cost IS NOT NULL AND m.status='active' AND a.status<>'suspended' AND coalesce(bal,0)>=cost);
 END LOOP;
 SELECT jsonb_build_object('id',id,'plan',plan) INTO pending FROM public.reseller_client_pix_orders WHERE client_id=auth.uid() AND status='pending' AND pix_expires_at>now() AND external_id IS NOT NULL ORDER BY created_at DESC LIMIT 1;
 RETURN jsonb_build_object('master_name',m.display_name,'master_phone',m.contact_phone,'current_plan',a.plan,'plans',plans,'pending',pending);
END $$;
REVOKE ALL ON FUNCTION public.reseller_client_pix_options() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_client_pix_options() TO authenticated;

CREATE OR REPLACE FUNCTION public.reseller_client_request_pix(_plan text,_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; s public.reseller_master_pix_settings%ROWTYPE; bal integer; price integer; cost integer; oid uuid;
BEGIN
 IF auth.uid() IS NULL OR _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 SELECT id INTO oid FROM public.reseller_client_pix_orders WHERE request_id=_request_id AND client_id=auth.uid();
 IF FOUND THEN RETURN oid; END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Conta não vinculada a um Master.'; END IF;
 IF a.status='suspended' THEN RAISE EXCEPTION 'Conta suspensa. Fale com seu Master.'; END IF;
 PERFORM 1 FROM public.reseller_masters WHERE id=a.master_id AND status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'Pix indisponível. Fale com seu Master.'; END IF;
 SELECT * INTO s FROM public.reseller_master_pix_settings WHERE master_id=a.master_id;
 price:=CASE _plan WHEN 'start' THEN s.price_start_cents WHEN 'pro' THEN s.price_pro_cents WHEN 'master' THEN s.price_master_cents END;
 IF NOT coalesce(s.enabled,false) OR s.token_ciphertext IS NULL OR price IS NULL THEN RAISE EXCEPTION 'Pix indisponível. Fale com seu Master.'; END IF;
 cost:=public.reseller_plan_charge(a,_plan);
 IF cost IS NULL THEN RAISE EXCEPTION 'Não é possível reduzir o plano antes do vencimento.'; END IF;
 SELECT balance INTO bal FROM public.reseller_credit_wallets WHERE master_id=a.master_id;
 IF coalesce(bal,0)<cost THEN RAISE EXCEPTION 'Pix indisponível no momento. Fale com seu Master.'; END IF;
 INSERT INTO public.reseller_client_pix_orders(master_id,account_id,client_id,plan,amount_cents,request_id,pix_expires_at)
 VALUES(a.master_id,a.id,auth.uid(),_plan,price,_request_id,now()+interval '30 minutes') RETURNING id INTO oid;
 RETURN oid;
END $$;
REVOKE ALL ON FUNCTION public.reseller_client_request_pix(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_client_request_pix(text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reseller_client_record_payment(_order_id uuid,_payment_id text,_amount_cents integer,_approved boolean,_cancelled boolean,_pix_code text,_expires_at timestamptz) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.reseller_client_pix_orders%ROWTYPE; r jsonb;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 SELECT * INTO o FROM public.reseller_client_pix_orders WHERE id=_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
 IF o.amount_cents<>_amount_cents OR (o.external_id IS NOT NULL AND o.external_id<>_payment_id) THEN RAISE EXCEPTION 'Pagamento não corresponde ao pedido.'; END IF;
 IF o.status IN ('paid','paid_unfulfilled') THEN RETURN o.status; END IF;
 UPDATE public.reseller_client_pix_orders SET external_id=_payment_id,pix_code=coalesce(nullif(_pix_code,''),pix_code),pix_expires_at=coalesce(_expires_at,pix_expires_at) WHERE id=o.id;
 IF _approved THEN
  BEGIN
   r:=public.reseller_activate_for_master(o.master_id,o.account_id,o.plan,o.request_id);
   UPDATE public.reseller_client_pix_orders SET status='paid',paid_at=now(),result=r WHERE id=o.id;
   RETURN 'paid';
  EXCEPTION WHEN OTHERS THEN
   UPDATE public.reseller_client_pix_orders SET status='paid_unfulfilled',paid_at=now(),result=jsonb_build_object('error',SQLERRM) WHERE id=o.id;
   RETURN 'paid_unfulfilled';
  END;
 ELSIF _cancelled THEN
  UPDATE public.reseller_client_pix_orders SET status='cancelled' WHERE id=o.id; RETURN 'cancelled';
 END IF;
 RETURN 'pending';
END $$;
REVOKE ALL ON FUNCTION public.reseller_client_record_payment(uuid,text,integer,boolean,boolean,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_client_record_payment(uuid,text,integer,boolean,boolean,text,timestamptz) TO service_role;
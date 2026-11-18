CREATE OR REPLACE FUNCTION public.uplist_commercial_license()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; a public.reseller_accounts%ROWTYPE; s text; contact text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF public.is_uplist_owner() THEN RETURN jsonb_build_object('model','owner','scope','app','valid',true,'status','active','device_limit',null); END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('model','commercial_master','scope','management','valid',true,'status',m.status,'device_limit',0); END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT p.email INTO contact FROM public.reseller_masters rm JOIN public.profiles p ON p.id=rm.user_id WHERE rm.id=a.master_id;
 s:=CASE WHEN a.status='suspended' THEN 'suspended' WHEN a.status='pending' THEN 'pending' WHEN a.valid_until IS NULL OR a.valid_until<=now() THEN 'expired' ELSE a.status END;
 RETURN jsonb_build_object('model','commercial_reseller','scope',CASE WHEN s='active' THEN 'app' ELSE 'management' END,'valid',s='active','status',s,'plan',a.plan,'expires_at',a.valid_until,'master_contact',contact,'device_limit',CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.uplist_commercial_app_allowed()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (public.is_uplist_owner() OR (NOT EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()) AND (NOT EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid() AND status='active' AND valid_until>now()))))
$$;
CREATE OR REPLACE FUNCTION public.uplist_feature_enabled(_area text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.uplist_commercial_app_allowed() AND (public.is_uplist_owner() OR COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),(SELECT enabled FROM public.admin_area_settings WHERE area=_area),_area NOT IN ('migracao','painel-x3')))
$$;
CREATE OR REPLACE FUNCTION public.uplist_commercial_store_allowed(_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.uplist_commercial_app_allowed() OR _key IN ('uplist.onboarding-acknowledgement','brand-logo','branding','uplist.dismissed-announcements')
$$;
REVOKE ALL ON FUNCTION public.uplist_commercial_license(),public.uplist_commercial_app_allowed(),public.uplist_commercial_store_allowed(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.uplist_commercial_license(),public.uplist_commercial_app_allowed(),public.uplist_commercial_store_allowed(text) TO authenticated,service_role;
CREATE POLICY "Commercial entitlement customers" ON public.customers AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement devices" ON public.devices AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement playlists" ON public.playlists AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement DNS" ON public.own_dns AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement panel servers" ON public.panel_servers AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement panel connections" ON public.panel_connections AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement panel credentials" ON public.panel_credentials AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_app_allowed()) WITH CHECK(public.uplist_commercial_app_allowed());
CREATE POLICY "Commercial entitlement store" ON public.user_store AS RESTRICTIVE FOR ALL TO authenticated USING(public.uplist_commercial_store_allowed(key)) WITH CHECK(public.uplist_commercial_store_allowed(key));
CREATE OR REPLACE FUNCTION public.uplist_commercial_device_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; cap integer; existing boolean;
BEGIN
 IF TG_OP='UPDATE' AND NEW.reseller_id IS DISTINCT FROM OLD.reseller_id THEN RAISE EXCEPTION 'O aparelho não pode mudar de conta.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.reseller_id::text,0));
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=NEW.reseller_id FOR SHARE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF a.status<>'active' OR a.valid_until IS NULL OR a.valid_until<=now() THEN RAISE EXCEPTION 'Sua licença comercial não está ativa.'; END IF;
 IF TG_OP='UPDATE' THEN RETURN NEW; END IF;
 SELECT EXISTS(SELECT 1 FROM public.devices WHERE reseller_id=NEW.reseller_id AND (id=NEW.id OR (NEW.legacy_id IS NOT NULL AND legacy_id=NEW.legacy_id))) INTO existing;
 IF existing THEN RETURN NEW; END IF;
 cap:=CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END;
 IF cap IS NOT NULL AND (SELECT count(*) FROM public.devices WHERE reseller_id=NEW.reseller_id)>=cap THEN RAISE EXCEPTION 'Limite de % aparelhos do plano comercial atingido.',cap; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_commercial_device_guard BEFORE INSERT OR UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.uplist_commercial_device_guard();
CREATE OR REPLACE FUNCTION public.uplist_commercial_store_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; old_value jsonb; cap integer; added boolean;
BEGIN
 IF NEW.key<>'toolpro.clients' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=NEW.user_id FOR SHARE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF a.status<>'active' OR a.valid_until IS NULL OR a.valid_until<=now() THEN RAISE EXCEPTION 'Sua licença comercial não está ativa.'; END IF;
 IF jsonb_typeof(NEW.value)<>'array' THEN RAISE EXCEPTION 'Lista de aparelhos inválida.'; END IF;
 cap:=CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END;
 IF cap IS NULL OR jsonb_array_length(NEW.value)<=cap THEN RETURN NEW; END IF;
 SELECT value INTO old_value FROM public.user_store WHERE user_id=NEW.user_id AND key=NEW.key;
 SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.value) n WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(old_value)='array' THEN old_value ELSE '[]'::jsonb END) o WHERE o->>'id'=n->>'id') AND NOT EXISTS(SELECT 1 FROM public.devices d WHERE d.reseller_id=NEW.user_id AND coalesce(d.legacy_id,d.id::text)=n->>'id')) INTO added;
 IF added THEN RAISE EXCEPTION 'Limite de % aparelhos do plano comercial atingido.',cap; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_commercial_store_guard BEFORE INSERT OR UPDATE ON public.user_store FOR EACH ROW EXECUTE FUNCTION public.uplist_commercial_store_guard();
ALTER TABLE public.reseller_credit_orders ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX reseller_orders_request_once ON public.reseller_credit_orders(request_id) WHERE request_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer,_request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF _request_id IS NULL OR _credits NOT IN (5,10,20,50,100) THEN RAISE EXCEPTION 'Pacote inválido.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text,1));
 SELECT * INTO o FROM public.reseller_credit_orders WHERE request_id=_request_id;
 IF FOUND THEN
  IF o.master_id<>mid OR o.credits_count<>_credits THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN o.id;
 END IF;
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,_credits*1500,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $$;
CREATE OR REPLACE FUNCTION public.reseller_activate(_account_id uuid,_plan text,_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; acc public.reseller_accounts%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE; cost integer:=public.reseller_plan_cost(_plan); prior public.reseller_credit_transactions%ROWTYPE; op text; until timestamptz;
BEGIN
 IF auth.uid() IS NULL OR _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 IF cost IS NULL THEN RAISE EXCEPTION 'Plano inválido.'; END IF;
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id=_request_id;
 IF FOUND THEN
  IF prior.master_id<>mid OR prior.reference_id IS DISTINCT FROM _account_id::text OR prior.operation NOT IN ('activation','renewal') OR prior.amount<>-cost THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=mid;
  RETURN jsonb_build_object('duplicate',true,'balance',prior.balance_after,'valid_until',acc.valid_until);
 END IF;
 SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Revendedor não pertence a este Master.'; END IF;
 IF acc.status='suspended' THEN RAISE EXCEPTION 'Revendedor suspenso.'; END IF;
 IF w.balance<cost THEN RAISE EXCEPTION 'Créditos insuficientes.'; END IF;
 op:=CASE WHEN acc.valid_until IS NULL THEN 'activation' ELSE 'renewal' END;
 until:=greatest(coalesce(acc.valid_until,now()),now())+interval '30 days';
 UPDATE public.reseller_credit_wallets SET balance=balance-cost,updated_at=now() WHERE id=w.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id,request_id) VALUES(mid,-cost,w.balance-cost,op,'Plano '||_plan||' · 30 dias',_account_id::text,_request_id);
 PERFORM set_config('uplist.reseller_credit_op','on',true);
 UPDATE public.reseller_accounts SET plan=_plan,status='active',valid_until=until WHERE id=acc.id;
 PERFORM set_config('uplist.reseller_credit_op','off',true);
 RETURN jsonb_build_object('duplicate',false,'balance',w.balance-cost,'valid_until',until);
END $$;
CREATE OR REPLACE FUNCTION public.reseller_adjust_credits(_master_id uuid,_amount integer,_description text,_request_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w public.reseller_credit_wallets%ROWTYPE; prior public.reseller_credit_transactions%ROWTYPE;
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 IF _request_id IS NULL OR coalesce(_amount,0)=0 THEN RAISE EXCEPTION 'Ajuste inválido.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=_master_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master não encontrado.'; END IF;
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id=_request_id;
 IF FOUND THEN
  IF prior.master_id<>_master_id OR prior.amount<>_amount OR prior.operation<>'adjustment' OR prior.description IS DISTINCT FROM _description THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN prior.balance_after;
 END IF;
 IF w.balance+_amount<0 THEN RAISE EXCEPTION 'Saldo não pode ficar negativo.'; END IF;
 UPDATE public.reseller_credit_wallets SET balance=balance+_amount,updated_at=now() WHERE id=w.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,request_id) VALUES(_master_id,_amount,w.balance+_amount,'adjustment',_description,_request_id);
 RETURN w.balance+_amount;
END $$;
CREATE OR REPLACE FUNCTION public.reseller_cancel_invite(_invite_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_invites%ROWTYPE;
BEGIN
 SELECT * INTO inv FROM public.reseller_invites WHERE id=_invite_id FOR UPDATE;
 IF NOT FOUND OR NOT(public.is_uplist_owner() OR inv.master_id=public.reseller_active_master_id()) THEN RAISE EXCEPTION 'Convite não encontrado ou Master suspenso.'; END IF;
 IF inv.status<>'pending' THEN RAISE EXCEPTION 'Este convite não está mais pendente.'; END IF;
 UPDATE public.reseller_invites SET status='cancelled',responded_at=now() WHERE id=inv.id;
END $$;
REVOKE ALL ON FUNCTION public.reseller_request_credits(integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_request_credits(integer,uuid) TO authenticated;
COMMENT ON FUNCTION public.uplist_commercial_license() IS 'Authoritative session-owned commercial model. Null means the unchanged direct Forgent flow; never derive identity from browser profile fields.';
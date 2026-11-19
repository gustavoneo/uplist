CREATE TABLE public.reseller_removed_accounts (id uuid PRIMARY KEY,reseller_id uuid NOT NULL UNIQUE,former_master_id uuid NOT NULL,plan text NOT NULL,status text NOT NULL DEFAULT 'suspended' CHECK(status='suspended'),valid_until timestamptz,archived_at timestamptz NOT NULL,record jsonb NOT NULL);
GRANT SELECT ON public.reseller_removed_accounts TO authenticated;
GRANT ALL ON public.reseller_removed_accounts TO service_role;
ALTER TABLE public.reseller_removed_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or removed client reads archive" ON public.reseller_removed_accounts FOR SELECT TO authenticated USING(public.is_uplist_owner() OR reseller_id=auth.uid());
CREATE OR REPLACE FUNCTION public.reseller_delete_master(_master_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_uplist_owner(),false) THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE id=_master_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master não encontrado.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=m.id FOR UPDATE;
 IF coalesce(w.balance,0)<>0 THEN RAISE EXCEPTION 'Este Master possui créditos. Zere o saldo antes de excluir.'; END IF;
 PERFORM id FROM public.reseller_accounts WHERE master_id=m.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.reseller_accounts WHERE master_id=m.id AND archived_at IS NULL) THEN RAISE EXCEPTION 'Este Master possui revendedores vinculados. Resolva esses vínculos antes de excluir para preservar as licenças.'; END IF;
 INSERT INTO public.reseller_removed_accounts(id,reseller_id,former_master_id,plan,status,valid_until,archived_at,record) SELECT a.id,a.reseller_id,a.master_id,a.plan,'suspended',a.valid_until,a.archived_at,to_jsonb(a) FROM public.reseller_accounts a WHERE a.master_id=m.id AND a.archived_at IS NOT NULL;
 DELETE FROM public.reseller_accounts WHERE master_id=m.id AND archived_at IS NOT NULL;
 DELETE FROM public.reseller_invites WHERE master_id=m.id;
 DELETE FROM public.reseller_credit_transactions WHERE master_id=m.id;
 DELETE FROM public.reseller_credit_orders WHERE master_id=m.id;
 DELETE FROM public.reseller_credit_wallets WHERE master_id=m.id;
 DELETE FROM public.reseller_masters WHERE id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.reseller_delete_master(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_delete_master(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.uplist_commercial_license() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; a public.reseller_accounts%ROWTYPE; r public.reseller_removed_accounts%ROWTYPE; s text; contact text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF public.is_uplist_owner() THEN RETURN jsonb_build_object('model','owner','scope','app','valid',true,'status','active','device_limit',null); END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('model','commercial_master','scope',CASE WHEN m.status='active' THEN 'app' ELSE 'management' END,'valid',m.status='active','status',m.status,'plan','pro','device_limit',m.app_device_limit); END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN
  SELECT * INTO r FROM public.reseller_removed_accounts WHERE reseller_id=auth.uid();
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('model','commercial_reseller','scope','management','valid',false,'status','suspended','plan',r.plan,'expires_at',r.valid_until,'master_contact',null,'device_limit',CASE r.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
 END IF;
 SELECT p.email INTO contact FROM public.reseller_masters rm JOIN public.profiles p ON p.id=rm.user_id WHERE rm.id=a.master_id;
 s:=CASE WHEN a.status='suspended' THEN 'suspended' WHEN a.status='pending' THEN 'pending' WHEN a.valid_until IS NULL OR a.valid_until<=now() THEN 'expired' ELSE a.status END;
 RETURN jsonb_build_object('model','commercial_reseller','scope',CASE WHEN s='active' THEN 'app' ELSE 'management' END,'valid',s='active','status',s,'plan',a.plan,'expires_at',a.valid_until,'master_contact',contact,'device_limit',CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.uplist_commercial_app_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (public.is_uplist_owner() OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active') OR (NOT EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()) AND NOT EXISTS(SELECT 1 FROM public.reseller_removed_accounts WHERE reseller_id=auth.uid()) AND (NOT EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid() AND status='active' AND valid_until>now()))))
$$;
CREATE FUNCTION public.reseller_removed_identity_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.reseller_removed_accounts WHERE reseller_id=NEW.reseller_id) THEN RAISE EXCEPTION 'Cliente excluído da rede. Consulte o Owner.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_removed_identity_guard BEFORE INSERT ON public.reseller_accounts FOR EACH ROW EXECUTE FUNCTION public.reseller_removed_identity_guard();
REVOKE ALL ON FUNCTION public.reseller_removed_identity_guard() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.uplist_commercial_license(),public.uplist_commercial_app_allowed() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.uplist_commercial_license(),public.uplist_commercial_app_allowed() TO authenticated,service_role;
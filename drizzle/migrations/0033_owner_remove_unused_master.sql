CREATE OR REPLACE FUNCTION public.reseller_delete_master(_master_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE m public.reseller_masters%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_uplist_owner(),false) THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE id=_master_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master não encontrado.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=m.id FOR UPDATE;
 IF coalesce(w.balance,0)<>0 THEN RAISE EXCEPTION 'Este Master possui créditos. A exclusão não foi realizada.'; END IF;
 IF EXISTS(SELECT 1 FROM public.reseller_accounts WHERE master_id=m.id)
 OR EXISTS(SELECT 1 FROM public.reseller_invites WHERE master_id=m.id)
 OR EXISTS(SELECT 1 FROM public.reseller_credit_orders WHERE master_id=m.id)
 OR EXISTS(SELECT 1 FROM public.reseller_credit_transactions WHERE master_id=m.id)
 THEN RAISE EXCEPTION 'Este Master possui vínculos ou histórico. Use Suspender para preservar esses dados.'; END IF;
 DELETE FROM public.reseller_credit_wallets WHERE master_id=m.id;
 DELETE FROM public.reseller_masters WHERE id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.reseller_delete_master(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_delete_master(uuid) TO authenticated, service_role;
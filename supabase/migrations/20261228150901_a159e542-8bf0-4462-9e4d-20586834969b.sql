CREATE OR REPLACE FUNCTION public.reseller_client_request_pix(_plan text, _request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; s public.reseller_master_pix_settings%ROWTYPE; bal integer; price integer; cost integer; oid uuid;
BEGIN
 PERFORM public.central_assert_renewals();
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
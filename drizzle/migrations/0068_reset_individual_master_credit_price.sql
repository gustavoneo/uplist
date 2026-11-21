CREATE FUNCTION public.reseller_reset_master_credit_price(_master_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 PERFORM public.reseller_set_master_credit_price(_master_id,NULL);
END $$;
REVOKE ALL ON FUNCTION public.reseller_reset_master_credit_price(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_reset_master_credit_price(uuid) TO authenticated;
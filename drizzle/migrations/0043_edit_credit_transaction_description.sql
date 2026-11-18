CREATE OR REPLACE FUNCTION public.reseller_edit_transaction_description(_id uuid, _description text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
  UPDATE public.reseller_credit_transactions SET description = NULLIF(left(btrim(coalesce(_description,'')),200),'') WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Movimentação não encontrada.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.reseller_edit_transaction_description(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_edit_transaction_description(uuid,text) TO authenticated;
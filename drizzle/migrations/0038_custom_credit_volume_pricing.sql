CREATE OR REPLACE FUNCTION public.reseller_credit_price_cents(_credits integer)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE discount integer;
BEGIN
 IF _credits IS NULL OR _credits < 1 OR _credits > 2045222 THEN RAISE EXCEPTION 'Quantidade de créditos inválida.'; END IF;
 discount := CASE WHEN _credits >= 1000 THEN 30 WHEN _credits >= 500 THEN 20 WHEN _credits >= 300 THEN 15 WHEN _credits > 200 THEN 10 ELSE 0 END;
 RETURN (_credits::bigint * 1500 * (100-discount) / 100)::integer;
END $$;
REVOKE ALL ON FUNCTION public.reseller_credit_price_cents(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_credit_price_cents(integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer,_request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid; price integer;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 price := public.reseller_credit_price_cents(_credits);
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text,1));
 SELECT * INTO o FROM public.reseller_credit_orders WHERE request_id=_request_id;
 IF FOUND THEN
  IF o.master_id<>mid OR o.credits_count<>_credits THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN o.id;
 END IF;
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,price,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $$;
REVOKE ALL ON FUNCTION public.reseller_request_credits(integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_request_credits(integer,uuid) TO authenticated;
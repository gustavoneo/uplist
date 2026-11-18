CREATE OR REPLACE FUNCTION public.reseller_credit_price_cents(_credits integer)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE discount integer;
BEGIN
 IF _credits IS NULL OR _credits < 1 OR _credits > 2045222 THEN RAISE EXCEPTION 'Quantidade de créditos inválida.'; END IF;
 discount := CASE WHEN _credits >= 1000 THEN 30 WHEN _credits >= 500 THEN 20 WHEN _credits >= 300 THEN 15 WHEN _credits >= 200 THEN 10 ELSE 0 END;
 RETURN (_credits::bigint * 1500 * (100-discount) / 100)::integer;
END $$;
REVOKE ALL ON FUNCTION public.reseller_credit_price_cents(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_credit_price_cents(integer) TO authenticated,service_role;
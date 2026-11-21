CREATE TABLE public.reseller_credit_pricing_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 unit_price_cents integer NOT NULL DEFAULT 1500 CHECK (unit_price_cents>0),
 discount_tiers jsonb NOT NULL DEFAULT '[{"minCredits":200,"percent":10},{"minCredits":300,"percent":15},{"minCredits":500,"percent":20},{"minCredits":1000,"percent":30}]'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reseller_credit_pricing_settings TO authenticated;
GRANT ALL ON public.reseller_credit_pricing_settings TO service_role;
ALTER TABLE public.reseller_credit_pricing_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_master_read_credit_settings ON public.reseller_credit_pricing_settings FOR SELECT TO authenticated USING (public.is_uplist_owner() OR EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()));
CREATE FUNCTION public.reseller_credit_pricing() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT COALESCE((SELECT jsonb_build_object('unitPriceCents',unit_price_cents,'discountTiers',discount_tiers) FROM public.reseller_credit_pricing_settings WHERE id), '{"unitPriceCents":1500,"discountTiers":[{"minCredits":200,"percent":10},{"minCredits":300,"percent":15},{"minCredits":500,"percent":20},{"minCredits":1000,"percent":30}]}'::jsonb)
$$;
REVOKE ALL ON FUNCTION public.reseller_credit_pricing() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_credit_pricing() TO authenticated,service_role;
CREATE FUNCTION public.reseller_save_credit_pricing(_unit_price_cents integer,_discount_tiers jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t jsonb; threshold integer; pct integer; previous integer:=0; previous_pct integer:=0;
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 IF _unit_price_cents IS NULL OR _unit_price_cents<=0 THEN RAISE EXCEPTION 'Preço inválido.'; END IF;
 IF jsonb_typeof(_discount_tiers) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Faixas inválidas.'; END IF;
 IF jsonb_array_length(_discount_tiers)>10 THEN RAISE EXCEPTION 'Máximo de 10 faixas.'; END IF;
 FOR t IN SELECT value FROM jsonb_array_elements(_discount_tiers) LOOP
  IF jsonb_typeof(t) IS DISTINCT FROM 'object' OR jsonb_typeof(t->'minCredits') IS DISTINCT FROM 'number' OR jsonb_typeof(t->'percent') IS DISTINCT FROM 'number' OR (t->>'minCredits') !~ '^[0-9]+$' OR (t->>'percent') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Faixas inválidas.'; END IF;
  threshold:=(t->>'minCredits')::integer; pct:=(t->>'percent')::integer;
  IF threshold<=previous OR threshold>2045222 OR pct<0 OR pct>=100 OR pct<previous_pct THEN RAISE EXCEPTION 'Use quantidades crescentes e descontos de 0 a 99%%, sem redução nas faixas seguintes.'; END IF;
  previous:=threshold; previous_pct:=pct;
 END LOOP;
 INSERT INTO public.reseller_credit_pricing_settings(id,unit_price_cents,discount_tiers) VALUES(true,_unit_price_cents,_discount_tiers) ON CONFLICT(id) DO UPDATE SET unit_price_cents=EXCLUDED.unit_price_cents,discount_tiers=EXCLUDED.discount_tiers,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.reseller_save_credit_pricing(integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_save_credit_pricing(integer,jsonb) TO authenticated;
CREATE FUNCTION public.reseller_configured_credit_total(_credits integer,_unit_price_cents integer,_discount_tiers jsonb) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE discount integer; total numeric;
BEGIN
 IF _credits IS NULL OR _credits<1 OR _credits>2045222 OR _unit_price_cents IS NULL OR _unit_price_cents<=0 THEN RAISE EXCEPTION 'Quantidade ou preço inválido.'; END IF;
 SELECT COALESCE(MAX((t->>'percent')::integer),0) INTO discount FROM jsonb_array_elements(_discount_tiers) t WHERE (t->>'minCredits')::integer<=_credits;
 total:=GREATEST(1,round(_credits::numeric*_unit_price_cents*(100-discount)/100));
 IF total>2147483647 THEN RAISE EXCEPTION 'Valor acima do limite por pedido. Reduza a quantidade.'; END IF;
 RETURN total::integer;
END $$;
REVOKE ALL ON FUNCTION public.reseller_configured_credit_total(integer,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_configured_credit_total(integer,integer,jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer,_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; par uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid; price integer; unit integer; config jsonb;
BEGIN
 SELECT id,parent_master_id INTO mid,par FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF par IS NOT NULL THEN RAISE EXCEPTION 'Sub-revendas compram créditos diretamente com o seu Master.'; END IF;
 IF _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text,1));
 SELECT * INTO o FROM public.reseller_credit_orders WHERE request_id=_request_id;
 IF FOUND THEN
  IF o.master_id<>mid OR o.credits_count<>_credits THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN o.id;
 END IF;
 PERFORM 1 FROM public.reseller_credit_pricing_settings WHERE id FOR SHARE;
 config:=public.reseller_credit_pricing();
 SELECT unit_price_cents INTO unit FROM public.reseller_master_credit_prices WHERE master_id=mid FOR SHARE;
 price:=public.reseller_configured_credit_total(_credits,COALESCE(unit,(config->>'unitPriceCents')::integer),config->'discountTiers');
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,price,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $$;
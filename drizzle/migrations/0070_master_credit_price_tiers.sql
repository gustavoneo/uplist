ALTER TABLE public.reseller_master_credit_prices ADD COLUMN price_tiers jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE FUNCTION public.reseller_tier_unit_price(_tiers jsonb,_credits integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT COALESCE(
  (SELECT (t->>'unitPriceCents')::integer FROM jsonb_array_elements(_tiers) t WHERE (t->>'minCredits')::integer<=_credits ORDER BY (t->>'minCredits')::integer DESC LIMIT 1),
  (SELECT (t->>'unitPriceCents')::integer FROM jsonb_array_elements(_tiers) t ORDER BY (t->>'minCredits')::integer ASC LIMIT 1))
$$;
GRANT EXECUTE ON FUNCTION public.reseller_tier_unit_price(jsonb,integer) TO authenticated,service_role;
CREATE FUNCTION public.reseller_set_master_credit_tiers(_master_id uuid,_tiers jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t jsonb; prev integer:=0; n integer;
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 PERFORM 1 FROM public.reseller_masters WHERE id=_master_id AND parent_master_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master direto não encontrado.'; END IF;
 IF _tiers IS NULL OR jsonb_typeof(_tiers)<>'array' THEN RAISE EXCEPTION 'Tabela inválida.'; END IF;
 n:=jsonb_array_length(_tiers);
 IF n=0 THEN UPDATE public.reseller_master_credit_prices SET price_tiers='[]'::jsonb,updated_at=now() WHERE master_id=_master_id; RETURN; END IF;
 IF n>10 THEN RAISE EXCEPTION 'Use até 10 faixas.'; END IF;
 FOR t IN SELECT * FROM jsonb_array_elements(_tiers) LOOP
  IF (t->>'minCredits')::integer IS NULL OR (t->>'minCredits')::integer<=prev OR (t->>'minCredits')::integer>2045222 THEN RAISE EXCEPTION 'Use quantidades crescentes.'; END IF;
  IF (t->>'unitPriceCents')::integer IS NULL OR (t->>'unitPriceCents')::integer<=0 THEN RAISE EXCEPTION 'Informe valores maiores que zero.'; END IF;
  prev:=(t->>'minCredits')::integer;
 END LOOP;
 INSERT INTO public.reseller_master_credit_prices(master_id,unit_price_cents,price_tiers) VALUES(_master_id,(_tiers->0->>'unitPriceCents')::integer,_tiers)
 ON CONFLICT(master_id) DO UPDATE SET unit_price_cents=EXCLUDED.unit_price_cents,price_tiers=EXCLUDED.price_tiers,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.reseller_set_master_credit_tiers(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_set_master_credit_tiers(uuid,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer,_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; par uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid; price integer; unit integer; tiers jsonb; config jsonb; total numeric;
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
 SELECT unit_price_cents,price_tiers INTO unit,tiers FROM public.reseller_master_credit_prices WHERE master_id=mid FOR SHARE;
 IF tiers IS NOT NULL AND jsonb_array_length(tiers)>0 THEN
  IF _credits IS NULL OR _credits<1 OR _credits>2045222 THEN RAISE EXCEPTION 'Quantidade ou preço inválido.'; END IF;
  total:=_credits::numeric*public.reseller_tier_unit_price(tiers,_credits);
  IF total>2147483647 THEN RAISE EXCEPTION 'Valor acima do limite por pedido. Reduza a quantidade.'; END IF;
  price:=total::integer;
 ELSE
  price:=public.reseller_configured_credit_total(_credits,COALESCE(unit,(config->>'unitPriceCents')::integer),config->'discountTiers');
 END IF;
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,price,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $$;
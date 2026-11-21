CREATE TABLE public.reseller_master_credit_prices (
 master_id uuid PRIMARY KEY REFERENCES public.reseller_masters(id) ON DELETE CASCADE,
 unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.reseller_master_credit_prices TO authenticated;
GRANT ALL ON public.reseller_master_credit_prices TO service_role;
ALTER TABLE public.reseller_master_credit_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_manage_credit_prices ON public.reseller_master_credit_prices FOR ALL TO authenticated USING (public.is_uplist_owner()) WITH CHECK (public.is_uplist_owner());
CREATE POLICY master_read_own_credit_price ON public.reseller_master_credit_prices FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.reseller_masters m WHERE m.id=master_id AND m.user_id=auth.uid()));
CREATE FUNCTION public.reseller_set_master_credit_price(_master_id uuid,_unit_price_cents integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 PERFORM 1 FROM public.reseller_masters WHERE id=_master_id AND parent_master_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Master direto não encontrado.'; END IF;
 IF _unit_price_cents IS NULL THEN DELETE FROM public.reseller_master_credit_prices WHERE master_id=_master_id;
 ELSIF _unit_price_cents <= 0 THEN RAISE EXCEPTION 'Informe um valor por crédito maior que zero.';
 ELSE INSERT INTO public.reseller_master_credit_prices(master_id,unit_price_cents) VALUES (_master_id,_unit_price_cents) ON CONFLICT (master_id) DO UPDATE SET unit_price_cents=EXCLUDED.unit_price_cents,updated_at=now(); END IF;
END $$;
REVOKE ALL ON FUNCTION public.reseller_set_master_credit_price(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_set_master_credit_price(uuid,integer) TO authenticated;
CREATE FUNCTION public.reseller_priced_credit_total(_credits integer,_unit_price_cents integer) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE discount integer; total numeric;
BEGIN
 IF _credits IS NULL OR _credits<1 OR _credits>2045222 OR _unit_price_cents IS NULL OR _unit_price_cents<=0 THEN RAISE EXCEPTION 'Quantidade ou preço inválido.'; END IF;
 discount := CASE WHEN _credits>=1000 THEN 30 WHEN _credits>=500 THEN 20 WHEN _credits>=300 THEN 15 WHEN _credits>=200 THEN 10 ELSE 0 END;
 total := round(_credits::numeric * _unit_price_cents * (100-discount) / 100);
 IF total>2147483647 THEN RAISE EXCEPTION 'Valor acima do limite por pedido. Reduza a quantidade.'; END IF;
 RETURN total::integer;
END $$;
REVOKE ALL ON FUNCTION public.reseller_priced_credit_total(integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_priced_credit_total(integer,integer) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer,_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; par uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid; price integer; unit integer;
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
 SELECT unit_price_cents INTO unit FROM public.reseller_master_credit_prices WHERE master_id=mid FOR SHARE;
 price := public.reseller_priced_credit_total(_credits,COALESCE(unit,1500));
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,price,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $$;
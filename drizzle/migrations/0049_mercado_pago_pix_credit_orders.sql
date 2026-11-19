ALTER TABLE public.reseller_credit_orders ADD COLUMN pix_code text, ADD COLUMN pix_expires_at timestamptz;
CREATE OR REPLACE FUNCTION public.reseller_request_pix(_credits integer,_request_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE oid uuid; o public.reseller_credit_orders%ROWTYPE;
BEGIN
 oid := public.reseller_request_credits(_credits,_request_id);
 SELECT * INTO o FROM public.reseller_credit_orders WHERE id=oid FOR UPDATE;
 IF o.payment_provider='owner_manual' AND o.external_id IS NULL AND o.status='pending' THEN
  UPDATE public.reseller_credit_orders SET payment_provider='mercado_pago',pix_expires_at=now()+interval '30 minutes' WHERE id=oid;
 ELSIF o.payment_provider IS DISTINCT FROM 'mercado_pago' THEN RAISE EXCEPTION 'Pedido não pertence ao Mercado Pago.'; END IF;
 RETURN oid;
END $$;
REVOKE ALL ON FUNCTION public.reseller_request_pix(integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_request_pix(integer,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.reseller_record_mp_payment(_order_id uuid,_payment_id text,_request_id uuid,_amount_cents integer,_approved boolean,_cancelled boolean,_pix_code text,_expires_at timestamptz) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.reseller_credit_orders%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 SELECT * INTO o FROM public.reseller_credit_orders WHERE id=_order_id FOR UPDATE;
 IF NOT FOUND OR o.payment_provider IS DISTINCT FROM 'mercado_pago' OR o.request_id IS DISTINCT FROM _request_id OR o.amount_cents IS DISTINCT FROM _amount_cents THEN RAISE EXCEPTION 'Pagamento não corresponde ao pedido.'; END IF;
 IF _payment_id IS NULL OR _payment_id !~ '^[0-9]{1,30}$' OR (o.external_id IS NOT NULL AND o.external_id<>_payment_id) THEN RAISE EXCEPTION 'Identificador de pagamento inválido.'; END IF;
 UPDATE public.reseller_credit_orders SET external_id=_payment_id,pix_code=COALESCE(_pix_code,pix_code),pix_expires_at=COALESCE(_expires_at,pix_expires_at) WHERE id=o.id;
 IF o.status='paid' THEN RETURN 'paid'; END IF;
 IF _approved THEN
  SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=o.master_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
  UPDATE public.reseller_credit_wallets SET balance=balance+o.credits_count,updated_at=now() WHERE id=w.id;
  UPDATE public.reseller_credit_orders SET status='paid',paid_at=now() WHERE id=o.id;
  INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id) VALUES(o.master_id,o.credits_count,w.balance+o.credits_count,'purchase',o.credits_count||' créditos · Pix Mercado Pago',o.id::text);
  RETURN 'paid';
 END IF;
 IF _cancelled THEN UPDATE public.reseller_credit_orders SET status='cancelled' WHERE id=o.id; RETURN 'cancelled'; END IF;
 RETURN o.status;
END $$;
REVOKE ALL ON FUNCTION public.reseller_record_mp_payment(uuid,text,uuid,integer,boolean,boolean,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_record_mp_payment(uuid,text,uuid,integer,boolean,boolean,text,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.reseller_confirm_order(_order_id uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.reseller_credit_orders%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE;
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso negado.'; END IF;
 SELECT * INTO o FROM public.reseller_credit_orders WHERE id=_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado.'; END IF;
 IF o.payment_provider='mercado_pago' THEN RAISE EXCEPTION 'Pagamento Pix exige confirmação do Mercado Pago.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=o.master_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
 IF o.status='paid' THEN RETURN w.balance; END IF;
 IF o.status<>'pending' THEN RAISE EXCEPTION 'Pedido cancelado.'; END IF;
 UPDATE public.reseller_credit_orders SET status='paid',paid_at=now() WHERE id=o.id;
 UPDATE public.reseller_credit_wallets SET balance=balance+o.credits_count,updated_at=now() WHERE id=w.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id) VALUES(o.master_id,o.credits_count,w.balance+o.credits_count,'purchase',o.credits_count||' créditos',o.id::text);
 RETURN w.balance+o.credits_count;
END $$;
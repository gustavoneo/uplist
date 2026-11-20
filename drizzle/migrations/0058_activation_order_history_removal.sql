ALTER TABLE public.activation_sale_orders ADD COLUMN hidden_at timestamptz;
ALTER TABLE public.activation_supplier_orders ADD COLUMN hidden_at timestamptz;
COMMENT ON COLUMN public.activation_sale_orders.hidden_at IS 'Hidden from Owner sales history only; payment settlement and idempotency remain intact.';
COMMENT ON COLUMN public.activation_supplier_orders.hidden_at IS 'Hidden from Owner supplier history only; activation and duplicate safeguards remain intact.';
CREATE OR REPLACE FUNCTION public.activation_hide_order(_id uuid, _kind text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Owner access required'; END IF;
 IF _kind = 'sale' THEN
  UPDATE public.activation_sale_orders SET hidden_at = coalesce(hidden_at, now()) WHERE id = _id AND owner_id = auth.uid();
 ELSIF _kind = 'supplier' THEN
  UPDATE public.activation_supplier_orders SET hidden_at = coalesce(hidden_at, now()) WHERE id = _id AND user_id = auth.uid();
 ELSE RAISE EXCEPTION 'Invalid order kind';
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.activation_hide_order(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activation_hide_order(uuid, text) TO authenticated;
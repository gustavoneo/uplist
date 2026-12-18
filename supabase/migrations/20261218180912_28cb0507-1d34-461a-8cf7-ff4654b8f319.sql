ALTER TABLE public.activation_sale_orders
  ADD COLUMN IF NOT EXISTS owner_notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS owner_notify_claimed_at timestamptz;

UPDATE public.activation_sale_orders SET owner_notified_at = updated_at WHERE status = 'paid' AND owner_notified_at IS NULL;

CREATE OR REPLACE FUNCTION public.activation_claim_sale_notice(_order_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 UPDATE public.activation_sale_orders SET owner_notify_claimed_at = now()
  WHERE id = _order_id AND status = 'paid' AND owner_notified_at IS NULL
    AND (owner_notify_claimed_at IS NULL OR owner_notify_claimed_at < now() - interval '2 minutes');
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n = 1;
END $$;

CREATE OR REPLACE FUNCTION public.activation_finish_sale_notice(_order_id uuid, _sent boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.activation_sale_orders
  SET owner_notified_at = CASE WHEN _sent THEN now() ELSE NULL END, owner_notify_claimed_at = NULL
  WHERE id = _order_id AND owner_notified_at IS NULL;
END $$;

REVOKE ALL ON FUNCTION public.activation_claim_sale_notice(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.activation_finish_sale_notice(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activation_claim_sale_notice(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.activation_finish_sale_notice(uuid, boolean) TO service_role;
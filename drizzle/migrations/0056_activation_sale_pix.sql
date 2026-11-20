CREATE TABLE public.activation_sale_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, owner_id uuid NOT NULL, request_id uuid NOT NULL,
 app_slug text NOT NULL, app_name text NOT NULL, mac text NOT NULL, customer_name text NOT NULL DEFAULT '', customer_phone text NOT NULL DEFAULT '',
 amount_cents integer NOT NULL CHECK (amount_cents > 0), status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','cancelled')),
 external_id text UNIQUE, pix_code text, expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'), supplier_order_id uuid REFERENCES public.activation_supplier_orders(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,request_id), UNIQUE(user_id,app_slug,mac)
);
GRANT SELECT ON public.activation_sale_orders TO authenticated;
GRANT ALL ON public.activation_sale_orders TO service_role;
ALTER TABLE public.activation_sale_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY activation_sale_owner_read ON public.activation_sale_orders FOR SELECT TO authenticated USING (owner_id = auth.uid() AND public.is_uplist_owner());
CREATE FUNCTION public.activation_record_sale_payment(_order_id uuid, _payment_id text, _request_id uuid, _owner_id uuid, _amount_cents integer, _approved boolean, _cancelled boolean, _pix_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.activation_sale_orders%ROWTYPE;
BEGIN
 SELECT * INTO o FROM public.activation_sale_orders WHERE id = _order_id FOR UPDATE;
 IF NOT FOUND OR o.request_id <> _request_id OR o.owner_id <> _owner_id OR o.amount_cents <> _amount_cents OR (o.external_id IS NOT NULL AND o.external_id <> _payment_id) THEN RAISE EXCEPTION 'Payment mismatch'; END IF;
 UPDATE public.activation_sale_orders SET external_id = _payment_id, pix_code = COALESCE(NULLIF(_pix_code,''),pix_code), status = CASE WHEN status = 'paid' OR _approved THEN 'paid' WHEN _cancelled THEN 'cancelled' ELSE status END, updated_at = now() WHERE id = o.id;
END $$;
REVOKE ALL ON FUNCTION public.activation_record_sale_payment(uuid,text,uuid,uuid,integer,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.activation_record_sale_payment(uuid,text,uuid,uuid,integer,boolean,boolean,text) TO service_role;
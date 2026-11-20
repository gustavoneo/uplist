CREATE TABLE public.activation_supplier_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 request_id uuid NOT NULL,
 app_slug text NOT NULL,
 app_name text NOT NULL,
 mac text NOT NULL,
 customer_name text NOT NULL DEFAULT '',
 customer_phone text NOT NULL DEFAULT '',
 sale_price numeric(12,2) NOT NULL CHECK (sale_price >= 0),
 supplier_id text,
 amount numeric(12,2),
 pix_code text,
 pix_qr_code text,
 payment_expires_at timestamptz,
 payment_status text NOT NULL DEFAULT 'UNKNOWN',
 activation_status text NOT NULL DEFAULT 'SUBMITTING',
 activated_at timestamptz,
 activation_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, request_id),
 UNIQUE(user_id, app_slug, mac),
 UNIQUE(supplier_id)
);
GRANT SELECT ON public.activation_supplier_orders TO authenticated;
GRANT ALL ON public.activation_supplier_orders TO service_role;
ALTER TABLE public.activation_supplier_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY activation_supplier_orders_own_read ON public.activation_supplier_orders FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_uplist_owner());
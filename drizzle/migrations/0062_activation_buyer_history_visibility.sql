CREATE POLICY activation_sale_buyer_read ON public.activation_sale_orders FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT SELECT ON public.activation_sale_orders TO authenticated;
CREATE TABLE public.activation_history_dismissals (
  user_id uuid NOT NULL,
  entry_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, entry_id)
);
GRANT SELECT, INSERT ON public.activation_history_dismissals TO authenticated;
GRANT ALL ON public.activation_history_dismissals TO service_role;
ALTER TABLE public.activation_history_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY activation_history_dismissals_read ON public.activation_history_dismissals FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY activation_history_dismissals_insert ON public.activation_history_dismissals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
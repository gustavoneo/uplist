CREATE TABLE public.admin_system_settings (
  key text PRIMARY KEY CHECK (key = 'office_bridge_url'),
  value text NOT NULL,
  updated_by uuid NOT NULL DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT office_bridge_https CHECK (value ~ '^https://[a-z0-9-]+\.trycloudflare\.com/?$')
);
GRANT SELECT, INSERT, UPDATE ON public.admin_system_settings TO authenticated;
GRANT ALL ON public.admin_system_settings TO service_role;
ALTER TABLE public.admin_system_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed in bridge settings read" ON public.admin_system_settings FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
CREATE POLICY "Master bridge settings insert" ON public.admin_system_settings FOR INSERT TO authenticated WITH CHECK (public.is_uplist_master() AND updated_by = auth.uid());
CREATE POLICY "Master bridge settings update" ON public.admin_system_settings FOR UPDATE TO authenticated USING (public.is_uplist_master()) WITH CHECK (public.is_uplist_master() AND updated_by = auth.uid());
CREATE FUNCTION public.audit_bridge_setting() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  INSERT INTO public.admin_audit(actor_id, action, resource, resource_id) VALUES (auth.uid(), TG_OP, 'admin_system_settings', NEW.key);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_bridge_setting() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER audit_bridge_setting BEFORE INSERT OR UPDATE ON public.admin_system_settings FOR EACH ROW EXECUTE FUNCTION public.audit_bridge_setting();
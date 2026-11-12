CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  whatsapp text,
  notes text,
  person_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own customers" ON public.customers FOR ALL TO authenticated USING (reseller_id = auth.uid()) WITH CHECK (reseller_id = auth.uid());
CREATE INDEX customers_reseller_whatsapp ON public.customers(reseller_id, whatsapp);
CREATE INDEX customers_reseller_name ON public.customers(reseller_id, name);
CREATE UNIQUE INDEX customers_reseller_person ON public.customers(reseller_id, person_key);

CREATE TABLE public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id text,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  reseller_id uuid NOT NULL DEFAULT auth.uid(),
  app_id text NOT NULL,
  mac text NOT NULL,
  device_key text,
  notes text,
  last_access timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO authenticated;
GRANT ALL ON public.devices TO service_role;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own devices" ON public.devices FOR ALL TO authenticated USING (reseller_id = auth.uid()) WITH CHECK (reseller_id = auth.uid());
CREATE INDEX devices_reseller_mac ON public.devices(reseller_id, mac);
CREATE INDEX devices_customer ON public.devices(customer_id);
CREATE UNIQUE INDEX devices_reseller_legacy ON public.devices(reseller_id, legacy_id);

CREATE TABLE public.playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id text,
  device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
  reseller_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL DEFAULT '',
  url text NOT NULL DEFAULT '',
  pin text,
  locked boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.playlists TO authenticated;
GRANT ALL ON public.playlists TO service_role;
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own playlists" ON public.playlists FOR ALL TO authenticated USING (reseller_id = auth.uid()) WITH CHECK (reseller_id = auth.uid());
CREATE INDEX playlists_device ON public.playlists(device_id);

CREATE TABLE public.own_dns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.own_dns TO authenticated;
GRANT ALL ON public.own_dns TO service_role;
ALTER TABLE public.own_dns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own dns" ON public.own_dns FOR ALL TO authenticated USING (reseller_id = auth.uid()) WITH CHECK (reseller_id = auth.uid());
CREATE INDEX own_dns_reseller ON public.own_dns(reseller_id);

-- Child rows must belong to the same reseller as their parent
CREATE OR REPLACE FUNCTION public.check_same_reseller() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'devices' THEN
    IF NOT EXISTS (SELECT 1 FROM public.customers WHERE id = NEW.customer_id AND reseller_id = NEW.reseller_id) THEN RAISE EXCEPTION 'customer belongs to another reseller'; END IF;
  ELSIF TG_TABLE_NAME = 'playlists' THEN
    IF NOT EXISTS (SELECT 1 FROM public.devices WHERE id = NEW.device_id AND reseller_id = NEW.reseller_id) THEN RAISE EXCEPTION 'device belongs to another reseller'; END IF;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END $$;
CREATE TRIGGER devices_same_reseller BEFORE INSERT OR UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.check_same_reseller();
CREATE TRIGGER playlists_same_reseller BEFORE INSERT OR UPDATE ON public.playlists FOR EACH ROW EXECUTE FUNCTION public.check_same_reseller();

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS migrated_to_relational boolean NOT NULL DEFAULT false;
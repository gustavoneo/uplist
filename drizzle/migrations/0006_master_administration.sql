CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role = 'master'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, role),
 UNIQUE (role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own role" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE FUNCTION public.is_uplist_master() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'master') $$;
REVOKE ALL ON FUNCTION public.is_uplist_master() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_uplist_master() TO authenticated, service_role;
CREATE TABLE public.admin_announcements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
 published boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_announcements TO authenticated;
GRANT ALL ON public.admin_announcements TO service_role;
ALTER TABLE public.admin_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published notices or Master read" ON public.admin_announcements FOR SELECT TO authenticated USING (published OR public.is_uplist_master());
CREATE POLICY "Master create notices" ON public.admin_announcements FOR INSERT TO authenticated WITH CHECK (public.is_uplist_master() AND created_by = auth.uid());
CREATE POLICY "Master update notices" ON public.admin_announcements FOR UPDATE TO authenticated USING (public.is_uplist_master()) WITH CHECK (public.is_uplist_master());
CREATE POLICY "Master delete notices" ON public.admin_announcements FOR DELETE TO authenticated USING (public.is_uplist_master());
CREATE TABLE public.admin_area_settings (
 area text PRIMARY KEY CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao')),
 enabled boolean NOT NULL DEFAULT true,
 updated_by uuid NOT NULL DEFAULT auth.uid(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.admin_area_settings TO authenticated;
GRANT ALL ON public.admin_area_settings TO service_role;
ALTER TABLE public.admin_area_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed in settings read" ON public.admin_area_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Master create settings" ON public.admin_area_settings FOR INSERT TO authenticated WITH CHECK (public.is_uplist_master() AND updated_by = auth.uid());
CREATE POLICY "Master update settings" ON public.admin_area_settings FOR UPDATE TO authenticated USING (public.is_uplist_master()) WITH CHECK (public.is_uplist_master() AND updated_by = auth.uid());
CREATE TABLE public.admin_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 action text NOT NULL,
 resource text NOT NULL,
 resource_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_audit TO authenticated;
GRANT ALL ON public.admin_audit TO service_role;
ALTER TABLE public.admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Master audit read" ON public.admin_audit FOR SELECT TO authenticated USING (public.is_uplist_master());
CREATE INDEX admin_audit_created_idx ON public.admin_audit (created_at DESC);
CREATE FUNCTION public.audit_master_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_uplist_master() THEN RAISE EXCEPTION 'Master access required'; END IF;
 IF TG_TABLE_NAME = 'admin_area_settings' THEN
  NEW.updated_by := auth.uid(); NEW.updated_at := now(); rid := NEW.area;
 ELSE
  IF TG_OP = 'INSERT' THEN NEW.created_by := auth.uid(); END IF;
  NEW.updated_at := now(); rid := NEW.id::text;
 END IF;
 INSERT INTO public.admin_audit(actor_id, action, resource, resource_id) VALUES(auth.uid(), TG_OP, TG_TABLE_NAME, rid);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_master_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER audit_notices BEFORE INSERT OR UPDATE ON public.admin_announcements FOR EACH ROW EXECUTE FUNCTION public.audit_master_change();
CREATE TRIGGER audit_settings BEFORE INSERT OR UPDATE ON public.admin_area_settings FOR EACH ROW EXECUTE FUNCTION public.audit_master_change();
REVOKE DELETE ON public.admin_announcements FROM authenticated;
COMMENT ON TABLE public.user_roles IS 'Only one Master; assigned by controlled privileged operation, never by an app endpoint.';
COMMENT ON TABLE public.admin_audit IS 'Append-only administrative audit; stores identifiers only, not sensitive payloads.';
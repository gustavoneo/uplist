ALTER TABLE public.admin_area_settings DROP CONSTRAINT admin_area_settings_area_check;
ALTER TABLE public.admin_area_settings ADD CONSTRAINT admin_area_settings_area_check CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis'));
ALTER TABLE public.admin_user_features DROP CONSTRAINT admin_user_features_area_check;
ALTER TABLE public.admin_user_features ADD CONSTRAINT admin_user_features_area_check CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis'));
ALTER TABLE public.feature_usage_daily DROP CONSTRAINT feature_usage_daily_area_check;
ALTER TABLE public.feature_usage_daily ADD CONSTRAINT feature_usage_daily_area_check CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis'));
CREATE OR REPLACE FUNCTION public.uplist_feature_enabled(_area text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_uplist_master() OR CASE WHEN _area='paineis' THEN COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),false) ELSE COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),(SELECT enabled FROM public.admin_area_settings WHERE area=_area),_area NOT IN ('migracao','painel-x3')) END $$;
CREATE TABLE public.panel_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 panel_id text NOT NULL CHECK(panel_id='progestor'),
 session_ciphertext text NOT NULL,
 connected_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,panel_id)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.panel_connections TO authenticated;
GRANT ALL ON public.panel_connections TO service_role;
ALTER TABLE public.panel_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own enabled panel connections" ON public.panel_connections FOR ALL TO authenticated USING(user_id=auth.uid() AND public.uplist_feature_enabled('paineis')) WITH CHECK(user_id=auth.uid() AND public.uplist_feature_enabled('paineis'));
COMMENT ON TABLE public.panel_connections IS 'Account-owned encrypted panel sessions; never store passwords or return session ciphertext to the browser.';
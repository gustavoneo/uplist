ALTER TABLE public.admin_user_features DROP CONSTRAINT IF EXISTS admin_user_features_area_check;
ALTER TABLE public.admin_user_features ADD CONSTRAINT admin_user_features_area_check CHECK (area = ANY (ARRAY['clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis','loja-apps']::text[]));
ALTER TABLE public.feature_usage_daily DROP CONSTRAINT IF EXISTS feature_usage_daily_area_check;
ALTER TABLE public.feature_usage_daily ADD CONSTRAINT feature_usage_daily_area_check CHECK (area = ANY (ARRAY['clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis','loja-apps']::text[]));
ALTER TABLE public.admin_area_settings DROP CONSTRAINT IF EXISTS admin_area_settings_area_check;
ALTER TABLE public.admin_area_settings ADD CONSTRAINT admin_area_settings_area_check CHECK (area = ANY (ARRAY['clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao','paineis','loja-apps','panel-type:sigma','panel-type:progestor','panel-type:koffice','panel-type:warez']::text[]));
CREATE OR REPLACE FUNCTION public.uplist_feature_enabled(_area text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.uplist_commercial_app_allowed() AND (public.is_uplist_owner() OR COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),(SELECT enabled FROM public.admin_area_settings WHERE area=_area),_area NOT IN ('migracao','painel-x3','loja-apps')))
$$;
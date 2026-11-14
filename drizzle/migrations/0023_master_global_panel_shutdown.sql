CREATE OR REPLACE FUNCTION public.uplist_feature_enabled(_area text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
SELECT public.is_uplist_master() OR CASE WHEN _area='paineis' THEN
COALESCE((SELECT enabled FROM public.admin_area_settings WHERE area=_area),true)
AND COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),false)
ELSE COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),(SELECT enabled FROM public.admin_area_settings WHERE area=_area),_area NOT IN ('migracao','painel-x3')) END
$function$;
GRANT EXECUTE ON FUNCTION public.uplist_feature_enabled(text) TO authenticated, service_role;
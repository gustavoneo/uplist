CREATE TABLE public.admin_user_features (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 area text NOT NULL CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao')),
 enabled boolean NOT NULL,
 updated_by uuid NOT NULL DEFAULT auth.uid(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,area)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_user_features TO authenticated;
GRANT ALL ON public.admin_user_features TO service_role;
ALTER TABLE public.admin_user_features ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own feature permissions or Master" ON public.admin_user_features FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.is_uplist_master());
CREATE POLICY "Master manage feature permissions" ON public.admin_user_features FOR ALL TO authenticated USING(public.is_uplist_master()) WITH CHECK(public.is_uplist_master() AND updated_by=auth.uid());
CREATE FUNCTION public.uplist_feature_enabled(_area text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_uplist_master() OR COALESCE((SELECT enabled FROM public.admin_user_features WHERE user_id=auth.uid() AND area=_area),(SELECT enabled FROM public.admin_area_settings WHERE area=_area),true)
$$;
REVOKE ALL ON FUNCTION public.uplist_feature_enabled(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.uplist_feature_enabled(text) TO authenticated,service_role;
CREATE FUNCTION public.audit_user_feature_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_uplist_master() THEN RAISE EXCEPTION 'Master access required'; END IF;
 IF TG_OP='DELETE' THEN
  INSERT INTO public.admin_audit(actor_id,action,resource,resource_id) VALUES(auth.uid(),TG_OP,TG_TABLE_NAME,OLD.user_id::text||':'||OLD.area);
  RETURN OLD;
 END IF;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=now();
 INSERT INTO public.admin_audit(actor_id,action,resource,resource_id) VALUES(auth.uid(),TG_OP,TG_TABLE_NAME,NEW.user_id::text||':'||NEW.area);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.audit_user_feature_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER audit_user_features BEFORE INSERT OR UPDATE OR DELETE ON public.admin_user_features FOR EACH ROW EXECUTE FUNCTION public.audit_user_feature_change();
CREATE TABLE public.feature_usage_daily (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 area text NOT NULL CHECK (area IN ('clientes','playlists','troca-dns','dns-propria','m3u','manual-apps','backups','personalizacao','painel-x3','migracao')),
 day date NOT NULL DEFAULT CURRENT_DATE,
 visits integer NOT NULL DEFAULT 1 CHECK(visits>0),
 last_used_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,area,day)
);
GRANT SELECT ON public.feature_usage_daily TO authenticated;
GRANT ALL ON public.feature_usage_daily TO service_role;
ALTER TABLE public.feature_usage_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Master usage read" ON public.feature_usage_daily FOR SELECT TO authenticated USING(public.is_uplist_master());
CREATE INDEX feature_usage_day_idx ON public.feature_usage_daily(day DESC);
CREATE FUNCTION public.record_feature_visit(_area text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF public.is_uplist_master() THEN RETURN; END IF;
 IF NOT public.uplist_feature_enabled(_area) THEN RAISE EXCEPTION 'Feature unavailable'; END IF;
 INSERT INTO public.feature_usage_daily(user_id,area) VALUES(auth.uid(),_area)
 ON CONFLICT(user_id,area,day) DO UPDATE SET visits=feature_usage_daily.visits+1,last_used_at=now()
 WHERE feature_usage_daily.last_used_at < now()-interval '30 seconds';
END $$;
REVOKE ALL ON FUNCTION public.record_feature_visit(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_feature_visit(text) TO authenticated;
CREATE FUNCTION public.master_usage_report() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.is_uplist_master() THEN RAISE EXCEPTION 'Master access required'; END IF;
 SELECT jsonb_build_object(
 'activeToday',(SELECT count(DISTINCT user_id) FROM public.feature_usage_daily WHERE day=CURRENT_DATE),
 'active30Days',(SELECT count(DISTINCT user_id) FROM public.feature_usage_daily WHERE day>=CURRENT_DATE-29),
 'visits30Days',(SELECT COALESCE(sum(visits),0) FROM public.feature_usage_daily WHERE day>=CURRENT_DATE-29),
 'ranking',COALESCE((SELECT jsonb_agg(x ORDER BY visits DESC) FROM (SELECT area,sum(visits) AS visits,count(DISTINCT user_id) AS users FROM public.feature_usage_daily WHERE day>=CURRENT_DATE-29 GROUP BY area) x),'[]'::jsonb),
 'daily',COALESCE((SELECT jsonb_agg(x ORDER BY day) FROM (SELECT day,sum(visits) AS visits FROM public.feature_usage_daily WHERE day>=CURRENT_DATE-29 GROUP BY day) x),'[]'::jsonb),
 'accounts',COALESCE((SELECT jsonb_agg(x) FROM (SELECT p.id,
 (SELECT count(*) FROM public.customers c WHERE c.reseller_id=p.id) AS customers,
 (SELECT count(*) FROM public.devices d WHERE d.reseller_id=p.id) AS devices,
 (SELECT count(*) FROM public.playlists l WHERE l.reseller_id=p.id) AS playlists,
 (SELECT max(last_used_at) FROM public.feature_usage_daily f WHERE f.user_id=p.id) AS last_used_at,
 (SELECT COALESCE(sum(visits),0) FROM public.feature_usage_daily f WHERE f.user_id=p.id AND f.day>=CURRENT_DATE-29) AS visits
 FROM public.profiles p) x),'[]'::jsonb)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.master_usage_report() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.master_usage_report() TO authenticated;
CREATE POLICY "Feature customers writes" ON public.customers AS RESTRICTIVE FOR ALL TO authenticated USING(true) WITH CHECK(public.uplist_feature_enabled('clientes'));
CREATE POLICY "Feature devices writes" ON public.devices AS RESTRICTIVE FOR ALL TO authenticated USING(true) WITH CHECK(public.uplist_feature_enabled('clientes'));
CREATE POLICY "Feature playlist writes" ON public.playlists AS RESTRICTIVE FOR ALL TO authenticated USING(true) WITH CHECK(public.uplist_feature_enabled('clientes') OR public.uplist_feature_enabled('playlists') OR public.uplist_feature_enabled('troca-dns'));
CREATE POLICY "Feature DNS writes" ON public.own_dns AS RESTRICTIVE FOR ALL TO authenticated USING(true) WITH CHECK(public.uplist_feature_enabled('dns-propria'));
CREATE FUNCTION public.uplist_store_write_allowed(_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN _key='uplist.clients' THEN public.uplist_feature_enabled('clientes') OR public.uplist_feature_enabled('playlists') OR public.uplist_feature_enabled('troca-dns') WHEN _key='uplist.own-dns' THEN public.uplist_feature_enabled('dns-propria') WHEN _key IN ('brand-logo','branding') THEN public.uplist_feature_enabled('personalizacao') ELSE true END
$$;
REVOKE ALL ON FUNCTION public.uplist_store_write_allowed(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.uplist_store_write_allowed(text) TO authenticated;
CREATE POLICY "Feature store writes" ON public.user_store AS RESTRICTIVE FOR ALL TO authenticated USING(true) WITH CHECK(public.uplist_store_write_allowed(key));
COMMENT ON TABLE public.feature_usage_daily IS 'Authenticated area visits since rollout, aggregated daily; not historical action counts. Master visits excluded.';
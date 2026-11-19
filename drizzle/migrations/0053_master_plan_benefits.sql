CREATE FUNCTION public.reseller_valid_plan_benefits(_benefits jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE k text; v jsonb; item jsonb;
BEGIN
 IF jsonb_typeof(_benefits) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each(_benefits) LOOP
  IF k NOT IN ('start','pro','master') OR jsonb_typeof(v) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(v)>8 THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(v) LOOP
   IF jsonb_typeof(item) IS DISTINCT FROM 'string' OR length(btrim(item #>> '{}')) NOT BETWEEN 1 AND 160 THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
ALTER TABLE public.reseller_master_pix_settings ADD COLUMN plan_benefits jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (public.reseller_valid_plan_benefits(plan_benefits));
GRANT SELECT(plan_benefits) ON public.reseller_master_pix_settings TO authenticated;
CREATE FUNCTION public.reseller_client_plan_benefits() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE benefits jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 SELECT s.plan_benefits INTO benefits FROM public.reseller_accounts a JOIN public.reseller_master_pix_settings s ON s.master_id=a.master_id WHERE a.reseller_id=auth.uid();
 RETURN coalesce(benefits,'{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.reseller_client_plan_benefits() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_client_plan_benefits() TO authenticated;
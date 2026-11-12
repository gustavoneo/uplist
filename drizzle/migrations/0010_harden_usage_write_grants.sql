REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.feature_usage_daily FROM authenticated,anon;
REVOKE ALL ON public.admin_user_features FROM anon;
GRANT SELECT ON public.feature_usage_daily TO authenticated;
COMMENT ON FUNCTION public.master_usage_report() IS 'Master-authorized aggregated usage report; never callable anonymously.';
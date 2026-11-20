REVOKE EXECUTE ON FUNCTION public.master_usage_report() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.master_usage_report() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.reseller_list_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_list_invites() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.central_assert_renewals() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.central_assert_renewals() TO service_role;
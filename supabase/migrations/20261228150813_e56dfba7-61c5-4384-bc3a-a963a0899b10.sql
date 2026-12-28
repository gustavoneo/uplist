REVOKE ALL ON TABLE public.central_renewal_state FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.central_renewal_state TO authenticated;
GRANT ALL ON TABLE public.central_renewal_state TO service_role;
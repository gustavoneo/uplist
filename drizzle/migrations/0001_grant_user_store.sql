GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_store TO authenticated;
GRANT ALL ON public.user_store TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
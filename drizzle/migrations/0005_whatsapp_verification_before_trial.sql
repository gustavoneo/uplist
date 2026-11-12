ALTER TABLE public.profiles
  ADD COLUMN phone text,
  ADD COLUMN phone_verified_at timestamptz,
  ADD COLUMN phone_verification_id text,
  ADD COLUMN phone_code_sent_at timestamptz;
COMMENT ON COLUMN public.profiles.phone_verified_at IS 'Written only by authenticated server functions after Central verifies the account-owned code.';
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
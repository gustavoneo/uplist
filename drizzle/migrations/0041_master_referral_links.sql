ALTER TABLE public.reseller_masters ADD COLUMN IF NOT EXISTS referral_code text UNIQUE DEFAULT lower(substr(replace(gen_random_uuid()::text,'-',''),1,10));
UPDATE public.reseller_masters SET referral_code = lower(substr(replace(gen_random_uuid()::text,'-',''),1,10)) WHERE referral_code IS NULL;

CREATE TABLE public.reseller_referrals (
  client_id uuid PRIMARY KEY,
  master_id uuid NOT NULL REFERENCES public.reseller_masters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reseller_referrals_master_idx ON public.reseller_referrals(master_id, created_at DESC);
GRANT SELECT ON public.reseller_referrals TO authenticated;
GRANT ALL ON public.reseller_referrals TO service_role;
ALTER TABLE public.reseller_referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Masters read own referrals" ON public.reseller_referrals FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.reseller_masters m WHERE m.id = master_id AND m.user_id = auth.uid()) OR public.is_uplist_owner());
CREATE POLICY "Clients read own referral" ON public.reseller_referrals FOR SELECT TO authenticated USING (client_id = auth.uid());

CREATE OR REPLACE FUNCTION public.reseller_link_referral(_user uuid, _code text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE;
BEGIN
  IF _user IS NULL OR coalesce(trim(_code),'') = '' THEN RETURN false; END IF;
  SELECT * INTO m FROM public.reseller_masters WHERE referral_code = lower(trim(_code)) AND status = 'active';
  IF NOT FOUND OR m.user_id = _user THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id = _user) THEN RETURN false; END IF;
  INSERT INTO public.reseller_referrals(client_id, master_id) VALUES (_user, m.id) ON CONFLICT (client_id) DO NOTHING;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.reseller_link_referral(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.uplist_referral_on_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  BEGIN
    PERFORM public.reseller_link_referral(NEW.id, NEW.raw_user_meta_data->>'referral_code');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS uplist_referral_on_signup ON auth.users;
CREATE TRIGGER uplist_referral_on_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.uplist_referral_on_signup();

-- Google sign-ups: only brand-new accounts (created in the last hour) may claim a referral.
CREATE OR REPLACE FUNCTION public.reseller_claim_referral(_code text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND created_at > now() - interval '1 hour') THEN RETURN false; END IF;
  RETURN public.reseller_link_referral(auth.uid(), _code);
END $$;
REVOKE ALL ON FUNCTION public.reseller_claim_referral(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_claim_referral(text) TO authenticated;
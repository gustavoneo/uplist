CREATE OR REPLACE FUNCTION public.reseller_link_referral(_user uuid, _code text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE m public.reseller_masters%ROWTYPE; meta jsonb; digits text;
BEGIN
  IF _user IS NULL OR coalesce(trim(_code),'') = '' THEN RETURN false; END IF;
  SELECT * INTO m FROM public.reseller_masters WHERE referral_code = lower(trim(_code)) AND status = 'active';
  IF NOT FOUND OR m.user_id = _user THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id = _user) OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user) THEN RETURN false; END IF;
  INSERT INTO public.reseller_referrals(client_id, master_id) VALUES (_user, m.id) ON CONFLICT (client_id) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.reseller_accounts WHERE reseller_id = _user) THEN
    SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id = _user;
    digits := nullif(regexp_replace(coalesce(meta->>'phone',''),'[^0-9]','','g'),'');
    PERFORM set_config('uplist.reseller_credit_op','accept',true);
    INSERT INTO public.reseller_accounts(reseller_id, master_id, display_name, contact_phone)
      VALUES (_user, m.id, nullif(trim(coalesce(meta->>'full_name', meta->>'name', meta->>'display_name','')),''), digits);
    PERFORM set_config('uplist.reseller_credit_op','off',true);
  END IF;
  RETURN true;
END $function$;

DO $$
BEGIN
  PERFORM set_config('uplist.reseller_credit_op','accept',true);
  INSERT INTO public.reseller_accounts(reseller_id, master_id, contact_phone)
  SELECT r.client_id, r.master_id, nullif(regexp_replace(coalesce(u.raw_user_meta_data->>'phone',''),'[^0-9]','','g'),'')
  FROM public.reseller_referrals r JOIN auth.users u ON u.id = r.client_id
  WHERE NOT EXISTS (SELECT 1 FROM public.reseller_accounts a WHERE a.reseller_id = r.client_id)
    AND NOT EXISTS (SELECT 1 FROM public.reseller_masters x WHERE x.user_id = r.client_id)
    AND NOT EXISTS (SELECT 1 FROM public.user_roles x WHERE x.user_id = r.client_id);
  PERFORM set_config('uplist.reseller_credit_op','off',true);
END $$;
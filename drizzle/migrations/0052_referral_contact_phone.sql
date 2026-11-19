CREATE OR REPLACE FUNCTION public.reseller_own_contact_missing() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid() AND archived_at IS NULL AND coalesce(contact_phone,'') !~ '^[0-9]{10,15}$');
$$;
CREATE OR REPLACE FUNCTION public.reseller_set_own_contact_phone(_phone text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE digits text := regexp_replace(coalesce(_phone,''),'[^0-9]','','g');
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF digits !~ '^[0-9]{10,11}$' THEN RAISE EXCEPTION 'Número incompleto, confira os dígitos'; END IF;
 UPDATE public.reseller_accounts SET contact_phone=digits WHERE reseller_id=auth.uid() AND archived_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.reseller_own_contact_missing() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reseller_set_own_contact_phone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_own_contact_missing() TO authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_set_own_contact_phone(text) TO authenticated;
ALTER TABLE public.reseller_masters ALTER COLUMN app_device_limit SET DEFAULT 300;
UPDATE public.reseller_masters SET app_device_limit=300 WHERE app_device_limit=50;
CREATE OR REPLACE FUNCTION public.uplist_commercial_license() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; a public.reseller_accounts%ROWTYPE; s text; contact text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF public.is_uplist_owner() THEN RETURN jsonb_build_object('model','owner','scope','app','valid',true,'status','active','device_limit',null); END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('model','commercial_master','scope',CASE WHEN m.status='active' THEN 'app' ELSE 'management' END,'valid',m.status='active','status',m.status,'plan','pro','device_limit',m.app_device_limit); END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT p.email INTO contact FROM public.reseller_masters rm JOIN public.profiles p ON p.id=rm.user_id WHERE rm.id=a.master_id;
 s:=CASE WHEN a.status='suspended' THEN 'suspended' WHEN a.status='pending' THEN 'pending' WHEN a.valid_until IS NULL OR a.valid_until<=now() THEN 'expired' ELSE a.status END;
 RETURN jsonb_build_object('model','commercial_reseller','scope',CASE WHEN s='active' THEN 'app' ELSE 'management' END,'valid',s='active','status',s,'plan',a.plan,'expires_at',a.valid_until,'master_contact',contact,'device_limit',CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
END $$;
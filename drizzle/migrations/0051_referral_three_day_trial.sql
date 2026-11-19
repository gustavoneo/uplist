ALTER TABLE public.reseller_accounts ADD COLUMN trial_until timestamptz;

CREATE OR REPLACE FUNCTION public.reseller_trial_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF coalesce(current_setting('uplist.reseller_trial',true),'off')='on' THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN NEW.trial_until:=NULL; ELSE NEW.trial_until:=OLD.trial_until; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_trial_guard BEFORE INSERT OR UPDATE ON public.reseller_accounts FOR EACH ROW EXECUTE FUNCTION public.reseller_trial_guard();

CREATE OR REPLACE FUNCTION public.reseller_in_trial(a public.reseller_accounts) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT a.status='pending' AND a.trial_until IS NOT NULL AND a.trial_until>now()
$$;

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
    PERFORM set_config('uplist.reseller_trial','on',true);
    INSERT INTO public.reseller_accounts(reseller_id, master_id, display_name, contact_phone, trial_until)
      VALUES (_user, m.id, nullif(trim(coalesce(meta->>'full_name', meta->>'name', meta->>'display_name','')),''), digits, now() + interval '3 days');
    PERFORM set_config('uplist.reseller_trial','off',true);
    PERFORM set_config('uplist.reseller_credit_op','off',true);
  END IF;
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.uplist_commercial_license() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; a public.reseller_accounts%ROWTYPE; r public.reseller_removed_accounts%ROWTYPE; s text; contact text; tr boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF public.is_uplist_owner() THEN RETURN jsonb_build_object('model','owner','scope','app','valid',true,'status','active','device_limit',null); END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('model','commercial_master','scope',CASE WHEN m.status='active' THEN 'app' ELSE 'management' END,'valid',m.status='active','status',m.status,'plan','pro','device_limit',m.app_device_limit); END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN
  SELECT * INTO r FROM public.reseller_removed_accounts WHERE reseller_id=auth.uid();
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('model','commercial_reseller','scope','management','valid',false,'status','suspended','plan',r.plan,'expires_at',r.valid_until,'master_contact',null,'device_limit',CASE r.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
 END IF;
 SELECT p.email INTO contact FROM public.reseller_masters rm JOIN public.profiles p ON p.id=rm.user_id WHERE rm.id=a.master_id;
 tr:=public.reseller_in_trial(a);
 IF tr THEN
  RETURN jsonb_build_object('model','commercial_reseller','scope','app','valid',true,'status','active','trial',true,'expires_at',a.trial_until,'master_contact',contact,'device_limit',10);
 END IF;
 s:=CASE WHEN a.status='suspended' THEN 'suspended' WHEN a.status='pending' AND a.trial_until IS NOT NULL THEN 'expired' WHEN a.status='pending' THEN 'pending' WHEN a.valid_until IS NULL OR a.valid_until<=now() THEN 'expired' ELSE a.status END;
 RETURN jsonb_build_object('model','commercial_reseller','scope',CASE WHEN s='active' THEN 'app' ELSE 'management' END,'valid',s='active','status',s,'plan',a.plan,'expires_at',coalesce(a.valid_until,a.trial_until),'master_contact',contact,'device_limit',CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
END $$;

CREATE OR REPLACE FUNCTION public.uplist_commercial_app_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (public.is_uplist_owner() OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active') OR (NOT EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()) AND NOT EXISTS(SELECT 1 FROM public.reseller_removed_accounts WHERE reseller_id=auth.uid()) AND (NOT EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid() AND ((status='active' AND valid_until>now()) OR (status='pending' AND trial_until>now()))))))
$$;

CREATE OR REPLACE FUNCTION public.uplist_commercial_device_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; cap integer; existing boolean; tr boolean;
BEGIN
 IF TG_OP='UPDATE' AND NEW.reseller_id IS DISTINCT FROM OLD.reseller_id THEN RAISE EXCEPTION 'O aparelho não pode mudar de conta.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.reseller_id::text,0));
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=NEW.reseller_id FOR SHARE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 tr:=public.reseller_in_trial(a);
 IF NOT tr AND (a.status<>'active' OR a.valid_until IS NULL OR a.valid_until<=now()) THEN RAISE EXCEPTION 'Sua licença comercial não está ativa.'; END IF;
 IF TG_OP='UPDATE' THEN RETURN NEW; END IF;
 SELECT EXISTS(SELECT 1 FROM public.devices WHERE reseller_id=NEW.reseller_id AND (id=NEW.id OR (NEW.legacy_id IS NOT NULL AND legacy_id=NEW.legacy_id))) INTO existing;
 IF existing THEN RETURN NEW; END IF;
 cap:=CASE WHEN tr THEN 10 WHEN a.plan='start' THEN 50 WHEN a.plan='pro' THEN 300 ELSE NULL END;
 IF cap IS NOT NULL AND (SELECT count(*) FROM public.devices WHERE reseller_id=NEW.reseller_id)>=cap THEN RAISE EXCEPTION 'Limite de % aparelhos do plano comercial atingido.',cap; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.uplist_commercial_store_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.reseller_accounts%ROWTYPE; old_value jsonb; cap integer; added boolean; tr boolean;
BEGIN
 IF NEW.key<>'toolpro.clients' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=NEW.user_id FOR SHARE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 tr:=public.reseller_in_trial(a);
 IF NOT tr AND (a.status<>'active' OR a.valid_until IS NULL OR a.valid_until<=now()) THEN RAISE EXCEPTION 'Sua licença comercial não está ativa.'; END IF;
 IF jsonb_typeof(NEW.value)<>'array' THEN RAISE EXCEPTION 'Lista de aparelhos inválida.'; END IF;
 cap:=CASE WHEN tr THEN 10 WHEN a.plan='start' THEN 50 WHEN a.plan='pro' THEN 300 ELSE NULL END;
 IF cap IS NULL OR jsonb_array_length(NEW.value)<=cap THEN RETURN NEW; END IF;
 SELECT value INTO old_value FROM public.user_store WHERE user_id=NEW.user_id AND key=NEW.key;
 SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.value) n WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(old_value)='array' THEN old_value ELSE '[]'::jsonb END) o WHERE o->>'id'=n->>'id') AND NOT EXISTS(SELECT 1 FROM public.devices d WHERE d.reseller_id=NEW.user_id AND coalesce(d.legacy_id,d.id::text)=n->>'id')) INTO added;
 IF added THEN RAISE EXCEPTION 'Limite de % aparelhos do plano comercial atingido.',cap; END IF;
 RETURN NEW;
END $$;

DO $$ BEGIN
 PERFORM set_config('uplist.reseller_trial','on',true);
 PERFORM set_config('uplist.reseller_credit_op','on',true);
 UPDATE public.reseller_accounts a SET trial_until=now()+interval '3 days'
  WHERE a.status='pending' AND a.valid_until IS NULL AND a.trial_until IS NULL
    AND EXISTS(SELECT 1 FROM public.reseller_referrals r WHERE r.client_id=a.reseller_id);
 PERFORM set_config('uplist.reseller_trial','off',true);
 PERFORM set_config('uplist.reseller_credit_op','off',true);
END $$;
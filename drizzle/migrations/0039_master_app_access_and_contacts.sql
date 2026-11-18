ALTER TABLE public.reseller_masters ADD COLUMN display_name text, ADD COLUMN contact_phone text, ADD COLUMN app_device_limit integer NOT NULL DEFAULT 50 CHECK (app_device_limit > 0);
UPDATE public.reseller_masters m SET display_name=nullif(trim(u.raw_user_meta_data->>'display_name'),''),contact_phone=CASE WHEN regexp_replace(coalesce(u.raw_user_meta_data->>'phone',''),'[^0-9]','','g') ~ '^[0-9]{10,11}$' THEN regexp_replace(u.raw_user_meta_data->>'phone','[^0-9]','','g') ELSE NULL END FROM auth.users u WHERE u.id=m.user_id;
CREATE FUNCTION public.reseller_master_contact_on_create() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE meta jsonb; digits text;
BEGIN
 SELECT raw_user_meta_data INTO meta FROM auth.users WHERE id=NEW.user_id;
 NEW.display_name:=coalesce(NEW.display_name,nullif(trim(meta->>'display_name'),''));
 digits:=regexp_replace(coalesce(meta->>'phone',''),'[^0-9]','','g');
 IF digits ~ '^55[0-9]{10,11}$' THEN digits:=substring(digits from 3); END IF;
 IF digits ~ '^[0-9]{10,11}$' THEN NEW.contact_phone:=coalesce(NEW.contact_phone,digits); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_master_contact_on_create BEFORE INSERT ON public.reseller_masters FOR EACH ROW EXECUTE FUNCTION public.reseller_master_contact_on_create();
CREATE FUNCTION public.reseller_master_signup_contact_check() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE digits text; n text;
BEGIN
 IF NEW.raw_user_meta_data->>'master_invite_token' IS NULL THEN RETURN NEW; END IF;
 n:=trim(coalesce(NEW.raw_user_meta_data->>'display_name',''));
 digits:=regexp_replace(coalesce(NEW.raw_user_meta_data->>'phone',''),'[^0-9]','','g');
 IF digits ~ '^55[0-9]{10,11}$' THEN digits:=substring(digits from 3); END IF;
 IF length(n)<1 OR length(n)>100 OR digits !~ '^[0-9]{10,11}$' THEN RAISE EXCEPTION 'Informe nome e telefone completos para cadastrar o Master.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_master_contact_check BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.reseller_master_signup_contact_check();
CREATE OR REPLACE FUNCTION public.uplist_commercial_license() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_masters%ROWTYPE; a public.reseller_accounts%ROWTYPE; s text; contact text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre novamente.'; END IF;
 IF public.is_uplist_owner() THEN RETURN jsonb_build_object('model','owner','scope','app','valid',true,'status','active','device_limit',null); END IF;
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid();
 IF FOUND THEN RETURN jsonb_build_object('model','commercial_master','scope',CASE WHEN m.status='active' THEN 'app' ELSE 'management' END,'valid',m.status='active','status',m.status,'plan','start','device_limit',m.app_device_limit); END IF;
 SELECT * INTO a FROM public.reseller_accounts WHERE reseller_id=auth.uid();
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT p.email INTO contact FROM public.reseller_masters rm JOIN public.profiles p ON p.id=rm.user_id WHERE rm.id=a.master_id;
 s:=CASE WHEN a.status='suspended' THEN 'suspended' WHEN a.status='pending' THEN 'pending' WHEN a.valid_until IS NULL OR a.valid_until<=now() THEN 'expired' ELSE a.status END;
 RETURN jsonb_build_object('model','commercial_reseller','scope',CASE WHEN s='active' THEN 'app' ELSE 'management' END,'valid',s='active','status',s,'plan',a.plan,'expires_at',a.valid_until,'master_contact',contact,'device_limit',CASE a.plan WHEN 'start' THEN 50 WHEN 'pro' THEN 300 ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.uplist_commercial_app_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (public.is_uplist_owner() OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active') OR (NOT EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()) AND (NOT EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid() AND status='active' AND valid_until>now()))))
$$;
CREATE FUNCTION public.uplist_master_device_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cap integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.reseller_id::text,0));
 SELECT app_device_limit INTO cap FROM public.reseller_masters WHERE user_id=NEW.reseller_id FOR SHARE;
 IF NOT FOUND OR TG_OP='UPDATE' THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.devices WHERE reseller_id=NEW.reseller_id AND (id=NEW.id OR (NEW.legacy_id IS NOT NULL AND legacy_id=NEW.legacy_id))) AND (SELECT count(*) FROM public.devices WHERE reseller_id=NEW.reseller_id)>=cap THEN RAISE EXCEPTION 'Limite de % aparelhos do Master atingido.',cap; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_master_device_guard BEFORE INSERT OR UPDATE ON public.devices FOR EACH ROW EXECUTE FUNCTION public.uplist_master_device_guard();
CREATE FUNCTION public.uplist_master_store_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cap integer; old_value jsonb; added boolean;
BEGIN
 IF NEW.key<>'toolpro.clients' THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,0));
 SELECT app_device_limit INTO cap FROM public.reseller_masters WHERE user_id=NEW.user_id FOR SHARE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF jsonb_typeof(NEW.value)<>'array' THEN RAISE EXCEPTION 'Lista de aparelhos inválida.'; END IF;
 IF jsonb_array_length(NEW.value)<=cap THEN RETURN NEW; END IF;
 SELECT value INTO old_value FROM public.user_store WHERE user_id=NEW.user_id AND key=NEW.key;
 SELECT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.value) n WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(old_value)='array' THEN old_value ELSE '[]'::jsonb END) o WHERE o->>'id'=n->>'id') AND NOT EXISTS(SELECT 1 FROM public.devices d WHERE d.reseller_id=NEW.user_id AND coalesce(d.legacy_id,d.id::text)=n->>'id')) INTO added;
 IF added THEN RAISE EXCEPTION 'Limite de % aparelhos do Master atingido.',cap; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_master_store_guard BEFORE INSERT OR UPDATE ON public.user_store FOR EACH ROW EXECUTE FUNCTION public.uplist_master_store_guard();
REVOKE ALL ON FUNCTION public.reseller_master_contact_on_create(),public.reseller_master_signup_contact_check(),public.uplist_master_device_guard(),public.uplist_master_store_guard() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.audit_user_feature_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF TG_OP='DELETE' AND auth.uid() IS NULL THEN
  RETURN OLD;
 END IF;
 IF auth.uid() IS NULL OR NOT public.is_uplist_master() THEN RAISE EXCEPTION 'Master access required'; END IF;
 IF TG_OP='DELETE' THEN
  INSERT INTO public.admin_audit(actor_id,action,resource,resource_id) VALUES(auth.uid(),TG_OP,TG_TABLE_NAME,OLD.user_id::text||':'||OLD.area);
  RETURN OLD;
 END IF;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=now();
 INSERT INTO public.admin_audit(actor_id,action,resource,resource_id) VALUES(auth.uid(),TG_OP,TG_TABLE_NAME,NEW.user_id::text||':'||NEW.area);
 RETURN NEW;
END $function$;
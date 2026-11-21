ALTER TABLE public.reseller_registration_links ADD COLUMN kind text NOT NULL DEFAULT 'client';
ALTER TABLE public.reseller_registration_links ADD CONSTRAINT reseller_registration_links_kind_check CHECK (kind IN ('client','sub_master'));

CREATE OR REPLACE FUNCTION public.reseller_create_registration_link(_token_hash text, _kind text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE m public.reseller_masters%ROWTYPE; result uuid;
BEGIN
 SELECT * INTO m FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF _token_hash IS NULL OR _token_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 IF _kind NOT IN ('client','sub_master') THEN RAISE EXCEPTION 'Tipo de convite inválido.'; END IF;
 IF _kind='sub_master' AND m.parent_master_id IS NOT NULL THEN RAISE EXCEPTION 'Uma Sub-revenda não pode convidar Sub-revendas.'; END IF;
 INSERT INTO public.reseller_registration_links(master_id,token_hash,kind) VALUES(m.id,_token_hash,_kind) RETURNING id INTO result;
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.reseller_create_registration_link(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_create_registration_link(text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reseller_parent_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
 IF TG_OP='UPDATE' AND NEW.parent_master_id IS NOT DISTINCT FROM OLD.parent_master_id THEN RETURN NEW; END IF;
 IF NEW.parent_master_id IS NOT NULL THEN
  IF NOT public.is_uplist_owner() AND auth.uid() IS NOT NULL AND NOT (TG_OP='INSERT' AND coalesce(current_setting('uplist.sub_master_invite',true),'off')='on') THEN RAISE EXCEPTION 'Somente o Owner define Sub-revendas.'; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE id=NEW.parent_master_id AND parent_master_id IS NOT NULL) THEN RAISE EXCEPTION 'Uma Sub-revenda não pode ter Sub-revendas.'; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE parent_master_id=NEW.id) THEN RAISE EXCEPTION 'Este Master já possui Sub-revendas.'; END IF;
 ELSIF TG_OP='UPDATE' AND NOT public.is_uplist_owner() AND auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Somente o Owner define Sub-revendas.';
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.reseller_consume_registration_link(_token text, _user_id uuid, _email text, _confirmed timestamp with time zone, _name text, _phone text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE inv public.reseller_registration_links%ROWTYPE; parent public.reseller_masters%ROWTYPE; result uuid; normalized text:=lower(trim(_email)); digits text:=regexp_replace(coalesce(_phone,''),'[^0-9]','','g');
BEGIN
 IF _user_id IS NULL OR _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 SELECT * INTO inv FROM public.reseller_registration_links WHERE token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 IF inv.status='accepted' AND inv.invited_user_id=_user_id THEN
  IF inv.kind='sub_master' THEN SELECT id INTO result FROM public.reseller_masters WHERE user_id=_user_id AND parent_master_id=inv.master_id;
  ELSE SELECT id INTO result FROM public.reseller_accounts WHERE reseller_id=_user_id AND master_id=inv.master_id; END IF;
  IF result IS NOT NULL THEN RETURN result; END IF;
 END IF;
 IF inv.status<>'pending' OR inv.expires_at<=now() THEN RAISE EXCEPTION 'Convite expirado ou cancelado.'; END IF;
 SELECT * INTO parent FROM public.reseller_masters WHERE id=inv.master_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'O Master deste convite está suspenso.'; END IF;
 IF inv.kind='sub_master' AND parent.parent_master_id IS NOT NULL THEN RAISE EXCEPTION 'Este convite de Sub-revenda não é mais válido.'; END IF;
 IF normalized IS NULL OR normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(normalized)>254 OR coalesce(length(trim(_name)),0) NOT BETWEEN 1 AND 100 OR digits !~ '^[0-9]{10,11}$' THEN RAISE EXCEPTION 'Confira nome, telefone e e-mail.'; END IF;
 IF (inv.invited_user_id IS NOT NULL AND inv.invited_user_id<>_user_id) OR (inv.invited_email IS NOT NULL AND inv.invited_email IS DISTINCT FROM normalized) THEN RAISE EXCEPTION 'Este convite já está reservado para outra conta.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text,0));
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id) OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=_user_id) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=_user_id) THEN RAISE EXCEPTION 'Esta conta já possui vínculo comercial ou administrativo.'; END IF;
 UPDATE public.reseller_registration_links SET invited_user_id=_user_id,invited_email=normalized WHERE id=inv.id;
 IF _confirmed IS NULL THEN RETURN NULL; END IF;
 IF inv.kind='sub_master' THEN
  PERFORM set_config('uplist.sub_master_invite','on',true);
  INSERT INTO public.reseller_masters(user_id,status,created_by,display_name,contact_phone,parent_master_id) VALUES(_user_id,'active',parent.user_id,trim(_name),digits,inv.master_id) RETURNING id INTO result;
  PERFORM set_config('uplist.sub_master_invite','off',true);
 ELSE
  PERFORM set_config('uplist.reseller_credit_op','accept',true);
  INSERT INTO public.reseller_accounts(reseller_id,master_id,display_name,contact_phone) VALUES(_user_id,inv.master_id,trim(_name),digits) RETURNING id INTO result;
  PERFORM set_config('uplist.reseller_credit_op','off',true);
 END IF;
 UPDATE public.reseller_registration_links SET status='accepted',accepted_at=now() WHERE id=inv.id;
 UPDATE public.reseller_invites SET status='cancelled',responded_at=now() WHERE invitee_id=_user_id AND status='pending';
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.reseller_read_registration_link(_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE inv public.reseller_registration_links%ROWTYPE;
BEGIN
 IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT l.* INTO inv FROM public.reseller_registration_links l JOIN public.reseller_masters m ON m.id=l.master_id WHERE l.token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') AND l.status='pending' AND l.expires_at>now() AND m.status='active';
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('expiresAt',inv.expires_at,'kind',inv.kind);
END $function$;
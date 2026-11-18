CREATE TABLE public.reseller_registration_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 master_id uuid NOT NULL REFERENCES public.reseller_masters(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 invited_user_id uuid,
 invited_email text,
 accepted_at timestamptz
);
GRANT SELECT ON public.reseller_registration_links TO authenticated;
GRANT ALL ON public.reseller_registration_links TO service_role;
ALTER TABLE public.reseller_registration_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner or sender reads registration links" ON public.reseller_registration_links FOR SELECT TO authenticated USING(public.is_uplist_owner() OR master_id=public.reseller_own_master_id());
ALTER TABLE public.reseller_accounts ADD COLUMN display_name text;
ALTER TABLE public.reseller_accounts ADD COLUMN contact_phone text;

CREATE FUNCTION public.reseller_create_registration_link(_token_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; result uuid;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF _token_hash IS NULL OR _token_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 INSERT INTO public.reseller_registration_links(master_id,token_hash) VALUES(mid,_token_hash) RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.reseller_cancel_registration_link(_invite_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 UPDATE public.reseller_registration_links SET status='cancelled' WHERE id=_invite_id AND master_id=mid AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite indisponível.'; END IF;
END $$;
CREATE FUNCTION public.reseller_read_registration_link(_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_registration_links%ROWTYPE;
BEGIN
 IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT l.* INTO inv FROM public.reseller_registration_links l JOIN public.reseller_masters m ON m.id=l.master_id WHERE l.token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') AND l.status='pending' AND l.expires_at>now() AND m.status='active';
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('expiresAt',inv.expires_at);
END $$;

-- Private helper: only auth lifecycle triggers and the authenticated wrapper can call it.
CREATE FUNCTION public.reseller_consume_registration_link(_token text,_user_id uuid,_email text,_confirmed timestamptz,_name text,_phone text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_registration_links%ROWTYPE; result uuid; normalized text:=lower(trim(_email)); digits text:=regexp_replace(coalesce(_phone,''),'[^0-9]','','g');
BEGIN
 IF _user_id IS NULL OR _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 SELECT * INTO inv FROM public.reseller_registration_links WHERE token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 IF inv.status='accepted' AND inv.invited_user_id=_user_id THEN
  SELECT id INTO result FROM public.reseller_accounts WHERE reseller_id=_user_id AND master_id=inv.master_id;
  IF result IS NOT NULL THEN RETURN result; END IF;
 END IF;
 IF inv.status<>'pending' OR inv.expires_at<=now() THEN RAISE EXCEPTION 'Convite expirado ou cancelado.'; END IF;
 PERFORM 1 FROM public.reseller_masters WHERE id=inv.master_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'O Master deste convite está suspenso.'; END IF;
 IF normalized IS NULL OR normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(normalized)>254 OR coalesce(length(trim(_name)),0) NOT BETWEEN 1 AND 100 OR digits !~ '^[0-9]{10,11}$' THEN RAISE EXCEPTION 'Confira nome, telefone e e-mail.'; END IF;
 IF (inv.invited_user_id IS NOT NULL AND inv.invited_user_id<>_user_id) OR (inv.invited_email IS NOT NULL AND inv.invited_email IS DISTINCT FROM normalized) THEN RAISE EXCEPTION 'Este convite já está reservado para outra conta.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text,0));
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id) OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=_user_id) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=_user_id) THEN RAISE EXCEPTION 'Esta conta já possui vínculo comercial ou administrativo.'; END IF;
 UPDATE public.reseller_registration_links SET invited_user_id=_user_id,invited_email=normalized WHERE id=inv.id;
 IF _confirmed IS NULL THEN RETURN NULL; END IF;
 PERFORM set_config('uplist.reseller_credit_op','accept',true);
 INSERT INTO public.reseller_accounts(reseller_id,master_id,display_name,contact_phone) VALUES(_user_id,inv.master_id,trim(_name),digits) RETURNING id INTO result;
 PERFORM set_config('uplist.reseller_credit_op','off',true);
 UPDATE public.reseller_registration_links SET status='accepted',accepted_at=now() WHERE id=inv.id;
 UPDATE public.reseller_invites SET status='cancelled',responded_at=now() WHERE invitee_id=_user_id AND status='pending';
 RETURN result;
END $$;
CREATE FUNCTION public.reseller_accept_registration_link(_token text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE usr auth.users%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta para continuar.'; END IF;
 SELECT * INTO usr FROM auth.users WHERE id=auth.uid();
 IF usr.email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Confirme seu e-mail antes de continuar.'; END IF;
 RETURN public.reseller_consume_registration_link(_token,usr.id,usr.email,usr.email_confirmed_at,usr.raw_user_meta_data->>'display_name',usr.raw_user_meta_data->>'phone');
END $$;
CREATE FUNCTION public.reseller_registration_signup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE token text:=NEW.raw_user_meta_data->>'reseller_registration_token';
BEGIN
 IF token IS NULL THEN RETURN NEW; END IF;
 IF NEW.raw_user_meta_data->>'master_invite_token' IS NOT NULL THEN RAISE EXCEPTION 'Use apenas um convite por cadastro.'; END IF;
 PERFORM public.reseller_consume_registration_link(token,NEW.id,NEW.email,NEW.email_confirmed_at,NEW.raw_user_meta_data->>'display_name',NEW.raw_user_meta_data->>'phone');
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_reseller_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.reseller_registration_signup();
CREATE TRIGGER uplist_reseller_confirm AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION public.reseller_registration_signup();
REVOKE ALL ON FUNCTION public.reseller_create_registration_link(text),public.reseller_cancel_registration_link(uuid),public.reseller_read_registration_link(text),public.reseller_consume_registration_link(text,uuid,text,timestamptz,text,text),public.reseller_accept_registration_link(text),public.reseller_registration_signup() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_create_registration_link(text),public.reseller_cancel_registration_link(uuid),public.reseller_accept_registration_link(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_read_registration_link(text) TO anon,authenticated,service_role;
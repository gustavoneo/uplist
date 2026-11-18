CREATE TABLE public.reseller_master_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL,
 token_hash text NOT NULL UNIQUE,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','cancelled')),
 invited_user_id uuid,
 accepted_at timestamptz
);
GRANT SELECT ON public.reseller_master_invites TO authenticated;
GRANT ALL ON public.reseller_master_invites TO service_role;
ALTER TABLE public.reseller_master_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads Master registration invites" ON public.reseller_master_invites FOR SELECT TO authenticated USING (public.is_uplist_owner());

CREATE FUNCTION public.reseller_create_master_invite(_email text, _token_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result uuid; normalized text := lower(trim(_email));
BEGIN
 IF NOT coalesce(public.is_uplist_owner(),false) THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 IF normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(normalized)>254 OR _token_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 IF EXISTS (SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE lower(p.email)=normalized) OR EXISTS (SELECT 1 FROM public.profiles p JOIN public.reseller_masters m ON m.user_id=p.id WHERE lower(p.email)=normalized) OR EXISTS (SELECT 1 FROM public.profiles p JOIN public.reseller_accounts a ON a.reseller_id=p.id WHERE lower(p.email)=normalized) THEN RAISE EXCEPTION 'Esta conta já possui um vínculo comercial ou administrativo.'; END IF;
 INSERT INTO public.reseller_master_invites(email,token_hash,created_by) VALUES(normalized,_token_hash,auth.uid()) RETURNING id INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.reseller_cancel_master_invite(_invite_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT coalesce(public.is_uplist_owner(),false) THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 UPDATE public.reseller_master_invites SET status='cancelled' WHERE id=_invite_id AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite indisponível.'; END IF;
END $$;

-- Only a bearer with the full unguessable token can read its minimal registration details.
CREATE FUNCTION public.reseller_read_master_invite(_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_master_invites%ROWTYPE;
BEGIN
 IF _token !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 SELECT * INTO inv FROM public.reseller_master_invites WHERE token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') AND status='pending' AND expires_at>now();
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=inv.created_by AND role='owner') THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('email',inv.email,'expiresAt',inv.expires_at);
END $$;

CREATE FUNCTION public.reseller_accept_master_invite(_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_master_invites%ROWTYPE; email_address text; confirmed timestamptz; result uuid;
BEGIN
 IF auth.uid() IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 SELECT * INTO inv FROM public.reseller_master_invites WHERE token_hash=encode(sha256(convert_to(_token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 IF inv.status='accepted' AND inv.invited_user_id=auth.uid() THEN
  SELECT id INTO result FROM public.reseller_masters WHERE user_id=auth.uid();
  IF result IS NOT NULL THEN RETURN result; END IF;
 END IF;
 IF inv.status<>'pending' OR inv.expires_at<=now() OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=inv.created_by AND role='owner') THEN RAISE EXCEPTION 'Convite expirado ou cancelado.'; END IF;
 SELECT email,email_confirmed_at INTO email_address,confirmed FROM auth.users WHERE id=auth.uid();
 IF confirmed IS NULL OR lower(email_address) IS DISTINCT FROM inv.email OR (inv.invited_user_id IS NOT NULL AND inv.invited_user_id<>auth.uid()) THEN RAISE EXCEPTION 'Confirme o e-mail deste convite antes de continuar.'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=auth.uid()) THEN RAISE EXCEPTION 'Esta conta já possui um vínculo comercial ou administrativo.'; END IF;
 INSERT INTO public.reseller_masters(user_id,created_by) VALUES(auth.uid(),inv.created_by) RETURNING id INTO result;
 UPDATE public.reseller_master_invites SET status='accepted',invited_user_id=auth.uid(),accepted_at=now() WHERE id=inv.id;
 RETURN result;
END $$;

-- A validated, email-bound invite is consumed on confirmed signup before any direct licensing access.
CREATE FUNCTION public.reseller_master_signup_invite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE token text := NEW.raw_user_meta_data->>'master_invite_token'; inv public.reseller_master_invites%ROWTYPE;
BEGIN
 IF token IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.email_confirmed_at IS NOT NULL THEN RETURN NEW; END IF;
 IF token !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Convite inválido.'; END IF;
 SELECT * INTO inv FROM public.reseller_master_invites WHERE token_hash=encode(sha256(convert_to(token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND OR inv.status<>'pending' OR inv.expires_at<=now() OR lower(NEW.email) IS DISTINCT FROM inv.email OR (inv.invited_user_id IS NOT NULL AND inv.invited_user_id<>NEW.id) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=inv.created_by AND role='owner') THEN RAISE EXCEPTION 'Convite inválido, expirado ou cancelado.'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=NEW.id) OR EXISTS(SELECT 1 FROM public.reseller_accounts WHERE reseller_id=NEW.id) OR EXISTS(SELECT 1 FROM public.reseller_masters WHERE user_id=NEW.id) THEN RAISE EXCEPTION 'Esta conta já possui um vínculo comercial ou administrativo.'; END IF;
 UPDATE public.reseller_master_invites SET invited_user_id=NEW.id WHERE id=inv.id;
 IF NEW.email_confirmed_at IS NOT NULL THEN
  INSERT INTO public.reseller_masters(user_id,created_by) VALUES(NEW.id,inv.created_by);
  UPDATE public.reseller_master_invites SET status='accepted',accepted_at=now() WHERE id=inv.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER uplist_master_signup_invite AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.reseller_master_signup_invite();
CREATE TRIGGER uplist_master_confirm_invite AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION public.reseller_master_signup_invite();

REVOKE ALL ON FUNCTION public.reseller_create_master_invite(text,text),public.reseller_cancel_master_invite(uuid),public.reseller_accept_master_invite(text),public.reseller_read_master_invite(text),public.reseller_master_signup_invite() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_create_master_invite(text,text),public.reseller_cancel_master_invite(uuid),public.reseller_accept_master_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reseller_read_master_invite(text) TO anon,authenticated,service_role;

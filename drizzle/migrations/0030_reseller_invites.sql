CREATE TABLE public.reseller_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_id uuid NOT NULL REFERENCES public.reseller_masters(id),
  invitee_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','cancelled','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  responded_at timestamptz
);
CREATE UNIQUE INDEX reseller_invites_one_pending ON public.reseller_invites (master_id, invitee_id) WHERE status = 'pending';
CREATE INDEX reseller_invites_invitee ON public.reseller_invites (invitee_id, created_at DESC);
GRANT SELECT ON public.reseller_invites TO authenticated;
GRANT ALL ON public.reseller_invites TO service_role;
ALTER TABLE public.reseller_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner, sender or invitee read invites" ON public.reseller_invites FOR SELECT TO authenticated
  USING (public.is_uplist_owner() OR master_id = public.reseller_own_master_id() OR invitee_id = auth.uid());

-- Masters no longer link accounts directly; links come only from an accepted invite (or the owner).
DROP POLICY "Owner or active master creates resellers" ON public.reseller_accounts;
CREATE POLICY "Owner creates resellers" ON public.reseller_accounts FOR INSERT TO authenticated WITH CHECK (public.is_uplist_owner());

CREATE OR REPLACE FUNCTION public.reseller_account_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE flag text := coalesce(current_setting('uplist.reseller_credit_op', true), '');
DECLARE owner boolean := coalesce(public.is_uplist_owner(), false);
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF (flag <> 'accept' AND NEW.reseller_id = auth.uid()) OR EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id = NEW.reseller_id) THEN RAISE EXCEPTION 'Um Master não pode ser cadastrado como revendedor.'; END IF;
  IF NOT (owner OR flag = 'on') THEN NEW.status := 'pending'; NEW.valid_until := NULL; END IF;
  NEW.created_at := now();
 ELSE
  NEW.reseller_id := OLD.reseller_id; NEW.created_at := OLD.created_at;
  IF NOT (owner OR flag = 'on') THEN NEW.master_id := OLD.master_id; NEW.status := OLD.status; NEW.valid_until := OLD.valid_until; NEW.plan := OLD.plan; END IF;
 END IF;
 NEW.updated_at := now();
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.reseller_send_invite(_email text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE mid uuid; target uuid; iid uuid;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id = auth.uid() AND status = 'active';
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 SELECT id INTO target FROM public.profiles WHERE lower(email) = lower(trim(_email)) LIMIT 1;
 IF target IS NULL THEN RAISE EXCEPTION 'Nenhuma conta encontrada com este e-mail.'; END IF;
 IF target = auth.uid() OR EXISTS (SELECT 1 FROM public.reseller_masters WHERE user_id = target) OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = target) THEN RAISE EXCEPTION 'Esta conta não pode ser convidada.'; END IF;
 IF EXISTS (SELECT 1 FROM public.reseller_accounts WHERE reseller_id = target) THEN RAISE EXCEPTION 'Esta conta já possui vínculo comercial.'; END IF;
 UPDATE public.reseller_invites SET status = 'expired' WHERE master_id = mid AND invitee_id = target AND status = 'pending' AND expires_at <= now();
 IF EXISTS (SELECT 1 FROM public.reseller_invites WHERE master_id = mid AND invitee_id = target AND status = 'pending') THEN RAISE EXCEPTION 'Já existe um convite pendente para esta conta.'; END IF;
 INSERT INTO public.reseller_invites(master_id, invitee_id) VALUES (mid, target) RETURNING id INTO iid;
 RETURN iid;
END $$;

CREATE OR REPLACE FUNCTION public.reseller_respond_invite(_invite_id uuid, _accept boolean)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE inv public.reseller_invites%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR _accept IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 SELECT * INTO inv FROM public.reseller_invites WHERE id = _invite_id AND invitee_id = auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite não encontrado.'; END IF;
 IF inv.status <> 'pending' THEN RAISE EXCEPTION 'Este convite não está mais pendente.'; END IF;
 IF inv.expires_at <= now() THEN
  UPDATE public.reseller_invites SET status = 'expired' WHERE id = inv.id;
  RETURN 'expired';
 END IF;
 IF NOT _accept THEN
  UPDATE public.reseller_invites SET status = 'rejected', responded_at = now() WHERE id = inv.id;
  RETURN 'rejected';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_masters WHERE id = inv.master_id AND status = 'active') THEN RAISE EXCEPTION 'O Master deste convite está suspenso.'; END IF;
 IF EXISTS (SELECT 1 FROM public.reseller_accounts WHERE reseller_id = auth.uid()) THEN RAISE EXCEPTION 'Sua conta já possui vínculo comercial.'; END IF;
 PERFORM set_config('uplist.reseller_credit_op', 'accept', true);
 INSERT INTO public.reseller_accounts(reseller_id, master_id) VALUES (auth.uid(), inv.master_id);
 PERFORM set_config('uplist.reseller_credit_op', 'off', true);
 UPDATE public.reseller_invites SET status = 'accepted', responded_at = now() WHERE id = inv.id;
 UPDATE public.reseller_invites SET status = 'cancelled', responded_at = now() WHERE invitee_id = auth.uid() AND status = 'pending' AND id <> inv.id;
 RETURN 'accepted';
END $$;

CREATE OR REPLACE FUNCTION public.reseller_cancel_invite(_invite_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE inv public.reseller_invites%ROWTYPE;
BEGIN
 SELECT * INTO inv FROM public.reseller_invites WHERE id = _invite_id FOR UPDATE;
 IF NOT FOUND OR NOT (public.is_uplist_owner() OR inv.master_id = public.reseller_own_master_id()) THEN RAISE EXCEPTION 'Convite não encontrado.'; END IF;
 IF inv.status <> 'pending' THEN RAISE EXCEPTION 'Este convite não está mais pendente.'; END IF;
 UPDATE public.reseller_invites SET status = 'cancelled', responded_at = now() WHERE id = inv.id;
END $$;

-- Invite lists with the counterpart's e-mail; pending invites past expiry are reported as expired.
CREATE OR REPLACE FUNCTION public.reseller_list_invites()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
 WITH v AS (
  SELECT i.id, i.master_id, i.invitee_id, i.created_at, i.expires_at, i.responded_at,
   CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END AS status,
   (SELECT p.email FROM public.reseller_masters m JOIN public.profiles p ON p.id = m.user_id WHERE m.id = i.master_id) AS master_email,
   (SELECT p.email FROM public.profiles p WHERE p.id = i.invitee_id) AS invitee_email
  FROM public.reseller_invites i
 )
 SELECT jsonb_build_object(
  'sent', coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'invitee_email',invitee_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v WHERE master_id = public.reseller_own_master_id()), '[]'::jsonb),
  'received', coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'master_email',master_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v WHERE invitee_id = auth.uid()), '[]'::jsonb),
  'all', CASE WHEN public.is_uplist_owner() THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'master_email',master_email,'invitee_email',invitee_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v), '[]'::jsonb) ELSE '[]'::jsonb END
 )
$$;

REVOKE ALL ON FUNCTION public.reseller_send_invite(text), public.reseller_respond_invite(uuid, boolean), public.reseller_cancel_invite(uuid), public.reseller_list_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_send_invite(text), public.reseller_respond_invite(uuid, boolean), public.reseller_cancel_invite(uuid), public.reseller_list_invites() TO authenticated;
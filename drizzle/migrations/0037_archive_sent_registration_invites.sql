ALTER TABLE public.reseller_master_invites ADD COLUMN hidden_at timestamptz;
ALTER TABLE public.reseller_registration_links ADD COLUMN hidden_at timestamptz;
CREATE OR REPLACE FUNCTION public.reseller_remove_registration_invite(_invite_id uuid, _kind text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _master uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.'; END IF;
  IF _kind = 'master' THEN
    IF NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
    PERFORM id FROM public.reseller_master_invites WHERE id = _invite_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Convite não encontrado.'; END IF;
    UPDATE public.reseller_master_invites SET hidden_at = coalesce(hidden_at, now()), status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END WHERE id = _invite_id;
  ELSIF _kind = 'client' THEN
    SELECT id INTO _master FROM public.reseller_masters WHERE user_id = auth.uid() AND status = 'active' FOR UPDATE;
    IF _master IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Masters ativos.'; END IF;
    PERFORM id FROM public.reseller_registration_links WHERE id = _invite_id AND master_id = _master FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Convite não encontrado.'; END IF;
    UPDATE public.reseller_registration_links SET hidden_at = coalesce(hidden_at, now()), status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END WHERE id = _invite_id AND master_id = _master;
  ELSE RAISE EXCEPTION 'Tipo de convite inválido.';
  END IF;
END; $$;
REVOKE ALL ON FUNCTION public.reseller_remove_registration_invite(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_remove_registration_invite(uuid,text) TO authenticated;
COMMENT ON FUNCTION public.reseller_remove_registration_invite(uuid,text) IS 'Owner/Master scoped sent-invite archival; cancels pending tokens, preserves accepted account links and history.';
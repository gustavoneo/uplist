CREATE OR REPLACE FUNCTION public.reseller_cancel_invite(_invite_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE inv public.reseller_invites%ROWTYPE;
BEGIN
 SELECT * INTO inv FROM public.reseller_invites WHERE id=_invite_id FOR UPDATE;
 IF NOT FOUND OR NOT(public.is_uplist_owner() OR coalesce(inv.master_id=public.reseller_active_master_id(),false)) THEN RAISE EXCEPTION 'Convite não encontrado ou Master suspenso.'; END IF;
 IF inv.status<>'pending' THEN RAISE EXCEPTION 'Este convite não está mais pendente.'; END IF;
 UPDATE public.reseller_invites SET status='cancelled',responded_at=now() WHERE id=inv.id;
END $$;
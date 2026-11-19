ALTER TABLE public.reseller_accounts ADD COLUMN archived_at timestamptz;
CREATE OR REPLACE FUNCTION public.reseller_remove_client(_account_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid uuid; acc public.reseller_accounts%ROWTYPE;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR UPDATE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=mid FOR UPDATE;
 IF acc.id IS NULL THEN RAISE EXCEPTION 'Cliente não encontrado ou sem permissão.'; END IF;
 IF acc.archived_at IS NOT NULL THEN RETURN; END IF;
 PERFORM set_config('uplist.reseller_credit_op','on',true);
 UPDATE public.reseller_accounts SET status='suspended',archived_at=now() WHERE id=acc.id AND master_id=mid;
 PERFORM set_config('uplist.reseller_credit_op','off',true);
END $$;
REVOKE ALL ON FUNCTION public.reseller_remove_client(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_remove_client(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.reseller_archive_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF OLD.archived_at IS NOT NULL THEN
  IF NEW.status <> 'suspended' OR NEW.archived_at IS DISTINCT FROM OLD.archived_at OR NEW.plan IS DISTINCT FROM OLD.plan OR NEW.valid_until IS DISTINCT FROM OLD.valid_until OR NEW.master_id IS DISTINCT FROM OLD.master_id THEN
   RAISE EXCEPTION 'Cliente excluído da rede. Ativação indisponível.';
  END IF;
 ELSIF NEW.archived_at IS NOT NULL AND coalesce(current_setting('uplist.reseller_credit_op',true),'') <> 'on' THEN
  RAISE EXCEPTION 'Use a exclusão protegida do cliente.';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reseller_z_archive_guard BEFORE UPDATE ON public.reseller_accounts FOR EACH ROW EXECUTE FUNCTION public.reseller_archive_guard();
COMMENT ON COLUMN public.reseller_accounts.archived_at IS 'Safe Master removal: retained suspended commercial entitlement prevents fallback to direct billing; no user data or credit history is deleted.';
ALTER TABLE public.reseller_masters ADD COLUMN IF NOT EXISTS parent_master_id uuid REFERENCES public.reseller_masters(id);
CREATE INDEX IF NOT EXISTS reseller_masters_parent ON public.reseller_masters(parent_master_id);
ALTER TABLE public.reseller_masters ADD CONSTRAINT reseller_masters_not_self_parent CHECK (parent_master_id IS NULL OR parent_master_id <> id);

CREATE OR REPLACE FUNCTION public.reseller_parent_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.parent_master_id IS NOT DISTINCT FROM OLD.parent_master_id THEN RETURN NEW; END IF;
 IF NEW.parent_master_id IS NOT NULL THEN
  IF NOT public.is_uplist_owner() AND auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Somente o Owner define Sub-revendas.'; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE id=NEW.parent_master_id AND parent_master_id IS NOT NULL) THEN RAISE EXCEPTION 'Uma Sub-revenda não pode ter Sub-revendas.'; END IF;
  IF EXISTS (SELECT 1 FROM public.reseller_masters WHERE parent_master_id=NEW.id) THEN RAISE EXCEPTION 'Este Master já possui Sub-revendas.'; END IF;
 ELSIF TG_OP='UPDATE' AND NOT public.is_uplist_owner() AND auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'Somente o Owner define Sub-revendas.';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reseller_parent_guard ON public.reseller_masters;
CREATE TRIGGER reseller_parent_guard BEFORE INSERT OR UPDATE ON public.reseller_masters FOR EACH ROW EXECUTE FUNCTION public.reseller_parent_guard();

CREATE OR REPLACE FUNCTION public.reseller_request_credits(_credits integer, _request_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE mid uuid; par uuid; o public.reseller_credit_orders%ROWTYPE; oid uuid; price integer;
BEGIN
 SELECT id, parent_master_id INTO mid, par FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF par IS NOT NULL THEN RAISE EXCEPTION 'Sub-revendas compram créditos diretamente com o seu Master.'; END IF;
 IF _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 price := public.reseller_credit_price_cents(_credits);
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text,1));
 SELECT * INTO o FROM public.reseller_credit_orders WHERE request_id=_request_id;
 IF FOUND THEN
  IF o.master_id<>mid OR o.credits_count<>_credits THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN o.id;
 END IF;
 INSERT INTO public.reseller_credit_orders(master_id,credits_count,amount_cents,request_id,payment_provider) VALUES(mid,_credits,price,_request_id,'owner_manual') RETURNING id INTO oid;
 RETURN oid;
END $function$;

CREATE OR REPLACE FUNCTION public.reseller_transfer_credits(_sub_id uuid, _amount integer, _request_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE mid uuid; pw public.reseller_credit_wallets%ROWTYPE; sw public.reseller_credit_wallets%ROWTYPE; prior public.reseller_credit_transactions%ROWTYPE;
BEGIN
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' AND parent_master_id IS NULL;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 IF _request_id IS NULL OR coalesce(_amount,0)<=0 OR _amount>100000 THEN RAISE EXCEPTION 'Quantidade inválida.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_masters WHERE id=_sub_id AND parent_master_id=mid) THEN RAISE EXCEPTION 'Sub-revenda não encontrada.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_request_id::text,1));
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id=_request_id;
 IF FOUND THEN
  IF prior.master_id<>mid OR prior.amount<>-_amount OR prior.operation<>'transfer_out' OR prior.reference_id<>_sub_id::text THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  RETURN prior.balance_after;
 END IF;
 IF mid < _sub_id THEN
  SELECT * INTO pw FROM public.reseller_credit_wallets WHERE master_id=mid FOR UPDATE;
  SELECT * INTO sw FROM public.reseller_credit_wallets WHERE master_id=_sub_id FOR UPDATE;
 ELSE
  SELECT * INTO sw FROM public.reseller_credit_wallets WHERE master_id=_sub_id FOR UPDATE;
  SELECT * INTO pw FROM public.reseller_credit_wallets WHERE master_id=mid FOR UPDATE;
 END IF;
 IF pw.id IS NULL OR sw.id IS NULL THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
 IF pw.balance < _amount THEN RAISE EXCEPTION 'Saldo insuficiente.'; END IF;
 UPDATE public.reseller_credit_wallets SET balance=balance-_amount,updated_at=now() WHERE id=pw.id;
 UPDATE public.reseller_credit_wallets SET balance=balance+_amount,updated_at=now() WHERE id=sw.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id,request_id)
  VALUES(mid,-_amount,pw.balance-_amount,'transfer_out','Transferência para Sub-revenda',_sub_id::text,_request_id);
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id)
  VALUES(_sub_id,_amount,sw.balance+_amount,'transfer_in','Créditos recebidos do Master',mid::text);
 RETURN pw.balance-_amount;
END $$;
REVOKE ALL ON FUNCTION public.reseller_transfer_credits(uuid,integer,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reseller_transfer_credits(uuid,integer,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reseller_my_submasters() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.display_name,'phone',s.contact_phone,'status',s.status,'email',u.email,'balance',coalesce(w.balance,0),
   'clients',(SELECT count(*) FROM public.reseller_accounts a WHERE a.master_id=s.id AND a.archived_at IS NULL)) ORDER BY s.created_at),'[]'::jsonb)
 FROM public.reseller_masters s JOIN public.reseller_masters p ON p.id=s.parent_master_id AND p.user_id=auth.uid() AND p.status='active'
 LEFT JOIN public.reseller_credit_wallets w ON w.master_id=s.id LEFT JOIN public.profiles u ON u.id=s.user_id
$$;
REVOKE ALL ON FUNCTION public.reseller_my_submasters() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reseller_my_submasters() TO authenticated;

CREATE OR REPLACE FUNCTION public.reseller_my_parent() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('name',p.display_name,'phone',p.contact_phone)
 FROM public.reseller_masters s JOIN public.reseller_masters p ON p.id=s.parent_master_id WHERE s.user_id=auth.uid()
$$;
REVOKE ALL ON FUNCTION public.reseller_my_parent() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reseller_my_parent() TO authenticated;
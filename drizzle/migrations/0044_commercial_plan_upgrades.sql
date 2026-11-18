ALTER TABLE public.reseller_credit_transactions ADD COLUMN requested_plan text, ADD COLUMN resulting_valid_until timestamptz;
ALTER TABLE public.reseller_credit_transactions DROP CONSTRAINT reseller_credit_transactions_operation_check;
ALTER TABLE public.reseller_credit_transactions ADD CONSTRAINT reseller_credit_transactions_operation_check CHECK (operation IN ('purchase','activation','renewal','adjustment','upgrade'));
CREATE OR REPLACE FUNCTION public.reseller_activate(_account_id uuid,_plan text,_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; acc public.reseller_accounts%ROWTYPE; w public.reseller_credit_wallets%ROWTYPE; target_cost integer:=public.reseller_plan_cost(_plan); cost integer; prior public.reseller_credit_transactions%ROWTYPE; op text; until timestamptz;
BEGIN
 IF auth.uid() IS NULL OR _request_id IS NULL THEN RAISE EXCEPTION 'Requisição inválida.'; END IF;
 IF target_cost IS NULL THEN RAISE EXCEPTION 'Plano inválido.'; END IF;
 SELECT id INTO mid FROM public.reseller_masters WHERE user_id=auth.uid() AND status='active' FOR SHARE;
 IF mid IS NULL THEN RAISE EXCEPTION 'Acesso exclusivo de Master ativo.'; END IF;
 SELECT * INTO w FROM public.reseller_credit_wallets WHERE master_id=mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Carteira não encontrada.'; END IF;
 SELECT * INTO prior FROM public.reseller_credit_transactions WHERE request_id=_request_id;
 IF FOUND THEN
  IF prior.master_id<>mid OR prior.reference_id IS DISTINCT FROM _account_id::text OR prior.operation NOT IN ('activation','renewal','upgrade') OR (prior.requested_plan IS NOT NULL AND prior.requested_plan IS DISTINCT FROM _plan) OR (prior.requested_plan IS NULL AND prior.amount<>-target_cost) THEN RAISE EXCEPTION 'Requisição já usada para outra operação.'; END IF;
  SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=mid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Revendedor não pertence a este Master.'; END IF;
  RETURN jsonb_build_object('duplicate',true,'balance',prior.balance_after,'valid_until',coalesce(prior.resulting_valid_until,acc.valid_until),'operation',prior.operation,'cost',-prior.amount);
 END IF;
 SELECT * INTO acc FROM public.reseller_accounts WHERE id=_account_id AND master_id=mid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Revendedor não pertence a este Master.'; END IF;
 IF acc.status='suspended' THEN RAISE EXCEPTION 'Revendedor suspenso.'; END IF;
 cost:=target_cost;
 op:=CASE WHEN acc.valid_until IS NULL THEN 'activation' ELSE 'renewal' END;
 until:=greatest(coalesce(acc.valid_until,now()),now())+interval '30 days';
 IF acc.status='active' AND acc.valid_until>now() THEN
  IF target_cost<public.reseller_plan_cost(acc.plan) THEN RAISE EXCEPTION 'Não é possível reduzir o plano antes do vencimento.'; END IF;
  IF target_cost>public.reseller_plan_cost(acc.plan) THEN
   cost:=target_cost-public.reseller_plan_cost(acc.plan); op:='upgrade'; until:=acc.valid_until;
  END IF;
 END IF;
 IF w.balance<cost THEN RAISE EXCEPTION 'Créditos insuficientes.'; END IF;
 UPDATE public.reseller_credit_wallets SET balance=balance-cost,updated_at=now() WHERE id=w.id;
 INSERT INTO public.reseller_credit_transactions(master_id,amount,balance_after,operation,description,reference_id,request_id,requested_plan,resulting_valid_until) VALUES(mid,-cost,w.balance-cost,op,CASE WHEN op='upgrade' THEN 'Upgrade '||acc.plan||' → '||_plan||' · vencimento mantido' ELSE 'Plano '||_plan||' · 30 dias' END,_account_id::text,_request_id,_plan,until);
 PERFORM set_config('uplist.reseller_credit_op','on',true);
 UPDATE public.reseller_accounts SET plan=_plan,status='active',valid_until=until WHERE id=acc.id;
 PERFORM set_config('uplist.reseller_credit_op','off',true);
 RETURN jsonb_build_object('duplicate',false,'balance',w.balance-cost,'valid_until',until,'operation',op,'cost',cost);
END $$;
REVOKE ALL ON FUNCTION public.reseller_activate(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reseller_activate(uuid,text,uuid) TO authenticated;
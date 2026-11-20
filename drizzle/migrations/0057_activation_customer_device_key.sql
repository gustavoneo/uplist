ALTER TABLE public.activation_sale_orders ADD COLUMN device_key text NOT NULL DEFAULT '';
ALTER TABLE public.activation_sale_orders ADD CONSTRAINT activation_sale_device_key_length CHECK (length(device_key) <= 100);
CREATE OR REPLACE FUNCTION public.register_confirmed_activation_customer(_order_id uuid, _app_id text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); ord public.activation_supplier_orders%ROWTYPE; sale public.activation_sale_orders%ROWTYPE; expected_app text;
BEGIN
 IF uid IS NULL OR NOT public.is_uplist_owner() THEN RAISE EXCEPTION 'Acesso exclusivo do Owner.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
 SELECT * INTO ord FROM public.activation_supplier_orders WHERE id=_order_id AND user_id=uid;
 IF NOT FOUND OR ord.payment_status <> 'PAID' OR ord.activation_status <> 'ACTIVATED' THEN RAISE EXCEPTION 'Ativação ainda não confirmada.'; END IF;
 SELECT * INTO sale FROM public.activation_sale_orders WHERE owner_id=uid AND supplier_order_id=ord.id AND status='paid';
 IF NOT FOUND THEN RAISE EXCEPTION 'Venda confirmada não encontrada.'; END IF;
 IF trim(coalesce(sale.customer_name,''))='' THEN RETURN 'no_customer'; END IF;
 expected_app := CASE WHEN ord.app_slug='ibo-smarters-player' THEN 'ibo-smarters' ELSE regexp_replace(ord.app_slug,'-vitalicio$','') END;
 IF _app_id IS DISTINCT FROM expected_app THEN RAISE EXCEPTION 'Aplicativo inválido.'; END IF;
 IF EXISTS(SELECT 1 FROM public.devices WHERE reseller_id=uid AND app_id=_app_id AND upper(mac)=upper(ord.mac)) OR EXISTS(SELECT 1 FROM public.user_store s CROSS JOIN LATERAL jsonb_array_elements(s.value) v WHERE s.user_id=uid AND s.key='toolpro.clients' AND v->>'appId'=_app_id AND upper(v->>'mac')=upper(ord.mac)) THEN RETURN 'existing'; END IF;
 PERFORM public.apply_client_changes(jsonb_build_array(jsonb_build_object('id',sale.id::text,'create',true,'before','{}'::jsonb,'changes',jsonb_build_object('name',sale.customer_name,'whatsapp',nullif(sale.customer_phone,''),'appId',_app_id,'mac',ord.mac,'key',sale.device_key,'lastAccess',0),'playlists','[]'::jsonb)));
 RETURN 'created';
END $$;
REVOKE ALL ON FUNCTION public.register_confirmed_activation_customer(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_confirmed_activation_customer(uuid,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.apply_client_changes(_changes jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE uid uuid := auth.uid(); item jsonb; cp jsonb; pp jsonb; device public.devices%ROWTYPE; customer public.customers%ROWTYPE; pl public.playlists%ROWTYPE; cid uuid; pk text; nm text; phone text; current_fields jsonb; k text; store jsonb; store_item jsonb; mirrored jsonb; new_item jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Entre novamente para salvar.'; END IF;
 IF jsonb_typeof(_changes)<>'array' OR jsonb_array_length(_changes)>2000 THEN RAISE EXCEPTION 'Alterações inválidas.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
 IF NOT public.uplist_store_write_allowed('toolpro.clients') THEN RAISE EXCEPTION 'Esta função não está liberada para sua conta.'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_changes) LOOP
  cp:=item->'changes';
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(cp) x WHERE x NOT IN ('name','whatsapp','notes','appId','mac','key','lastAccess')) THEN RAISE EXCEPTION 'Campo inválido.'; END IF;
  SELECT * INTO device FROM public.devices WHERE reseller_id=uid AND coalesce(legacy_id,id::text)=item->>'id' FOR UPDATE;
  IF NOT FOUND THEN
   IF coalesce((item->>'remove')::boolean,false) THEN CONTINUE; END IF;
   IF NOT coalesce((item->>'create')::boolean,false) THEN RAISE EXCEPTION 'Aparelho alterado ou excluído. Recarregue a página.'; END IF;
   IF NOT public.uplist_feature_enabled('clientes') THEN RAISE EXCEPTION 'Cadastro de clientes não liberado.'; END IF;
   nm:=trim(cp->>'name'); phone:=cp->>'whatsapp';
   IF coalesce(nm,'')='' THEN RAISE EXCEPTION 'Informe o nome do cliente.'; END IF;
   pk:=CASE WHEN regexp_replace(coalesce(phone,''),'[^0-9]','','g')<>'' THEN 'tel:'||regexp_replace(phone,'[^0-9]','','g') ELSE 'name:'||lower(nm) END;
   INSERT INTO public.customers(reseller_id,person_key,name,whatsapp) VALUES(uid,pk,nm,phone) ON CONFLICT(reseller_id,person_key) DO UPDATE SET name=EXCLUDED.name RETURNING id INTO cid;
   IF EXISTS(SELECT 1 FROM public.devices WHERE reseller_id=uid AND app_id=cp->>'appId' AND lower(mac)=lower(cp->>'mac')) THEN RAISE EXCEPTION 'Já existe um aparelho com esse MAC nesse aplicativo.'; END IF;
   INSERT INTO public.devices(reseller_id,legacy_id,customer_id,app_id,mac,device_key,notes,last_access) VALUES(uid,item->>'id',cid,cp->>'appId',upper(cp->>'mac'),cp->>'key',cp->>'notes',to_timestamp((cp->>'lastAccess')::double precision/1000)) RETURNING * INTO device;
  ELSE
   SELECT * INTO customer FROM public.customers WHERE id=device.customer_id AND reseller_id=uid FOR UPDATE;
   current_fields:=jsonb_build_object('name',customer.name,'whatsapp',customer.whatsapp,'notes',device.notes,'appId',device.app_id,'mac',device.mac,'key',coalesce(device.device_key,''),'lastAccess',coalesce(extract(epoch FROM device.last_access)*1000,0));
   FOR k IN SELECT jsonb_object_keys(coalesce(item->'before','{}')) LOOP
    IF current_fields->k IS DISTINCT FROM item->'before'->k THEN RAISE EXCEPTION 'Este dado foi alterado em outra aba. Recarregue antes de salvar.'; END IF;
   END LOOP;
   IF coalesce((item->>'remove')::boolean,false) THEN
    IF NOT public.uplist_feature_enabled('clientes') THEN RAISE EXCEPTION 'Exclusão não liberada.'; END IF;
    DELETE FROM public.devices WHERE id=device.id AND reseller_id=uid;
    DELETE FROM public.customers c WHERE c.id=device.customer_id AND c.reseller_id=uid AND NOT EXISTS(SELECT 1 FROM public.devices d WHERE d.customer_id=c.id);
    CONTINUE;
   END IF;
   IF cp<>'{}'::jsonb THEN
    IF NOT public.uplist_feature_enabled('clientes') THEN RAISE EXCEPTION 'Edição de clientes não liberada.'; END IF;
    nm:=CASE WHEN cp?'name' THEN trim(cp->>'name') ELSE customer.name END;
    phone:=CASE WHEN cp?'whatsapp' THEN cp->>'whatsapp' ELSE customer.whatsapp END;
    IF coalesce(nm,'')='' THEN RAISE EXCEPTION 'Informe o nome do cliente.'; END IF;
    pk:=CASE WHEN regexp_replace(coalesce(phone,''),'[^0-9]','','g')<>'' THEN 'tel:'||regexp_replace(phone,'[^0-9]','','g') ELSE 'name:'||lower(nm) END;
    cid:=device.customer_id;
    IF cp?'name' OR cp?'whatsapp' THEN
     INSERT INTO public.customers(reseller_id,person_key,name,whatsapp) VALUES(uid,pk,nm,phone) ON CONFLICT(reseller_id,person_key) DO UPDATE SET name=EXCLUDED.name,whatsapp=EXCLUDED.whatsapp RETURNING id INTO cid;
    END IF;
    IF EXISTS(SELECT 1 FROM public.devices d WHERE d.reseller_id=uid AND d.id<>device.id AND d.app_id=coalesce(cp->>'appId',device.app_id) AND lower(d.mac)=lower(coalesce(cp->>'mac',device.mac))) THEN RAISE EXCEPTION 'Já existe um aparelho com esse MAC nesse aplicativo.'; END IF;
    UPDATE public.devices SET customer_id=cid,app_id=coalesce(cp->>'appId',app_id),mac=CASE WHEN cp?'mac' THEN upper(cp->>'mac') ELSE mac END,device_key=CASE WHEN cp?'key' THEN cp->>'key' ELSE device_key END,notes=CASE WHEN cp?'notes' THEN cp->>'notes' ELSE notes END,last_access=CASE WHEN cp?'lastAccess' THEN to_timestamp((cp->>'lastAccess')::double precision/1000) ELSE last_access END WHERE id=device.id AND reseller_id=uid;
    DELETE FROM public.customers c WHERE c.id=device.customer_id AND c.reseller_id=uid AND NOT EXISTS(SELECT 1 FROM public.devices d WHERE d.customer_id=c.id);
   END IF;
  END IF;
  FOR pp IN SELECT value FROM jsonb_array_elements(coalesce(item->'playlists','[]')) LOOP
   IF NOT (public.uplist_feature_enabled('clientes') OR public.uplist_feature_enabled('playlists') OR public.uplist_feature_enabled('troca-dns')) THEN RAISE EXCEPTION 'Playlists não liberadas.'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(pp->'changes') x WHERE x NOT IN ('name','url','pin','locked','status')) THEN RAISE EXCEPTION 'Campo de playlist inválido.'; END IF;
   SELECT * INTO pl FROM public.playlists WHERE reseller_id=uid AND device_id=device.id AND coalesce(legacy_id,id::text)=pp->>'id' FOR UPDATE;
   IF NOT FOUND THEN
    IF coalesce((pp->>'remove')::boolean,false) THEN CONTINUE; END IF;
    IF NOT coalesce((pp->>'create')::boolean,false) THEN RAISE EXCEPTION 'Playlist alterada ou excluída. Recarregue.'; END IF;
    INSERT INTO public.playlists(reseller_id,device_id,legacy_id,name,url,pin,locked,status) VALUES(uid,device.id,pp->>'id',coalesce(pp->'changes'->>'name',''),coalesce(pp->'changes'->>'url',''),pp->'changes'->>'pin',coalesce((pp->'changes'->>'locked')::boolean,false),coalesce(pp->'changes'->>'status','active'));
   ELSE
    current_fields:=jsonb_build_object('name',pl.name,'url',pl.url,'pin',pl.pin,'locked',pl.locked,'status',pl.status);
    FOR k IN SELECT jsonb_object_keys(coalesce(pp->'before','{}')) LOOP
     IF current_fields->k IS DISTINCT FROM pp->'before'->k AND NOT (k='locked' AND current_fields->k='false'::jsonb AND pp->'before'->k='null'::jsonb) THEN RAISE EXCEPTION 'Playlist alterada em outra aba. Recarregue antes de salvar.'; END IF;
    END LOOP;
    IF coalesce((pp->>'remove')::boolean,false) THEN DELETE FROM public.playlists WHERE id=pl.id AND reseller_id=uid;
    ELSE UPDATE public.playlists SET name=coalesce(pp->'changes'->>'name',name),url=coalesce(pp->'changes'->>'url',url),pin=CASE WHEN pp->'changes'?'pin' THEN pp->'changes'->>'pin' ELSE pin END,locked=CASE WHEN pp->'changes'?'locked' THEN coalesce((pp->'changes'->>'locked')::boolean,false) ELSE locked END,status=coalesce(pp->'changes'->>'status',status) WHERE id=pl.id AND reseller_id=uid; END IF;
   END IF;
  END LOOP;
 END LOOP;
 -- Rebuild the safety mirror within the same transaction from authoritative rows, not the browser snapshot.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',coalesce(d.legacy_id,d.id::text),'name',c.name,'whatsapp',c.whatsapp,'notes',d.notes,'appId',d.app_id,'mac',d.mac,'key',coalesce(d.device_key,''),'lastAccess',coalesce(extract(epoch FROM d.last_access)*1000,0),'playlists',coalesce((SELECT jsonb_agg(jsonb_build_object('id',coalesce(p.legacy_id,p.id::text),'name',p.name,'url',p.url,'pin',p.pin,'locked',p.locked,'status',p.status) ORDER BY p.created_at,p.id) FROM public.playlists p WHERE p.device_id=d.id AND p.reseller_id=uid),'[]'::jsonb)) ORDER BY d.created_at,d.id),'[]'::jsonb) INTO mirrored FROM public.devices d JOIN public.customers c ON c.id=d.customer_id AND c.reseller_id=uid WHERE d.reseller_id=uid;
 INSERT INTO public.user_store(user_id,key,value,updated_at) VALUES(uid,'toolpro.clients',mirrored,now()) ON CONFLICT(user_id,key) DO UPDATE SET value=EXCLUDED.value,updated_at=EXCLUDED.updated_at;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_client_changes(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apply_client_changes(jsonb) TO authenticated;

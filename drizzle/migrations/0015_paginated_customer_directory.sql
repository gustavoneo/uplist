CREATE INDEX IF NOT EXISTS customers_directory_order ON public.customers (reseller_id, created_at, id);
CREATE INDEX IF NOT EXISTS devices_directory_customer ON public.devices (reseller_id, customer_id);
CREATE OR REPLACE FUNCTION public.customer_directory(_query text DEFAULT '', _app_ids text[] DEFAULT '{}', _app text DEFAULT '', _page integer DEFAULT 1, _size integer DEFAULT 25)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH search AS (
 SELECT lower(left(trim(coalesce(_query, '')), 100)) AS term,
 regexp_replace(left(trim(coalesce(_query, '')), 100), '[^0-9]', '', 'g') AS digits,
 lower(regexp_replace(left(trim(coalesce(_query, '')), 100), '[^a-fA-F0-9]', '', 'g')) AS mac_term
), owned AS (
 SELECT c.* FROM public.customers c WHERE c.reseller_id = auth.uid()
 AND EXISTS (SELECT 1 FROM public.devices d WHERE d.customer_id = c.id AND d.reseller_id = auth.uid())
), matched AS (
 SELECT c.* FROM owned c CROSS JOIN search s
 WHERE (coalesce(_app, '') = '' OR EXISTS (SELECT 1 FROM public.devices d WHERE d.customer_id=c.id AND d.reseller_id=auth.uid() AND d.app_id=_app))
 AND (s.term='' OR strpos(lower(c.name), s.term)>0
 OR (s.digits<>'' AND strpos(regexp_replace(coalesce(c.whatsapp,''), '[^0-9]', '', 'g'), s.digits)>0)
 OR EXISTS (SELECT 1 FROM public.devices d WHERE d.customer_id=c.id AND d.reseller_id=auth.uid() AND (
 strpos(lower(d.mac), s.term)>0 OR (s.mac_term<>'' AND s.term ~ '^[a-fA-F0-9: .-]+$' AND strpos(lower(regexp_replace(d.mac, '[^a-fA-F0-9]', '', 'g')),s.mac_term)>0)
 OR d.app_id=ANY(coalesce(_app_ids,'{}'::text[])))))
), totals AS (SELECT count(*) AS count FROM matched), bounds AS (
 SELECT greatest(1,least(coalesce(_page,1),greatest(1,ceil(count::numeric / greatest(1,least(coalesce(_size,25),50)))::integer))) AS page,
 greatest(1,least(coalesce(_size,25),50)) AS size, count FROM totals
), page_rows AS (
 SELECT c.* FROM matched c ORDER BY c.created_at,c.id LIMIT (SELECT size FROM bounds) OFFSET (SELECT (page-1)*size FROM bounds)
), groups AS (
 SELECT c.created_at, c.id, jsonb_build_object('key',coalesce(c.person_key,c.id::text),'name',c.name,'whatsapp',c.whatsapp,'apps',
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',coalesce(d.legacy_id,d.id::text),'name',c.name,'whatsapp',c.whatsapp,'appId',d.app_id,'mac',d.mac,'key',coalesce(d.device_key,''),'notes',d.notes,'lastAccess',coalesce(extract(epoch FROM d.last_access)*1000,0),'playlists',
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',coalesce(p.legacy_id,p.id::text),'name',p.name,'url',p.url,'pin',p.pin,'locked',p.locked,'status',p.status) ORDER BY p.created_at,p.id) FROM public.playlists p WHERE p.device_id=d.id AND p.reseller_id=auth.uid()),'[]'::jsonb)) ORDER BY d.created_at,d.id)
 FROM public.devices d WHERE d.customer_id=c.id AND d.reseller_id=auth.uid()),'[]'::jsonb)) AS item FROM page_rows c
)
SELECT jsonb_build_object('groups',coalesce((SELECT jsonb_agg(item ORDER BY created_at,id) FROM groups),'[]'::jsonb),'total',b.count,'page',b.page,'pageSize',b.size,
'usage',jsonb_build_object('people',(SELECT count(*) FROM owned),'macs',(SELECT count(*) FROM public.devices WHERE reseller_id=auth.uid()))) FROM bounds b;
$$;
REVOKE ALL ON FUNCTION public.customer_directory(text,text[],text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.customer_directory(text,text[],text,integer,integer) TO authenticated,service_role;
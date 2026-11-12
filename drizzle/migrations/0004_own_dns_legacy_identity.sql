ALTER TABLE public.own_dns ADD COLUMN legacy_id text;
COMMENT ON COLUMN public.own_dns.legacy_id IS 'Stable DNS identity from user_store, retained for reversible reads, backups and restores.';
UPDATE public.own_dns d SET legacy_id = (SELECT x.value->>'id' FROM public.user_store s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.value) = 'array' THEN s.value ELSE '[]'::jsonb END) x(value) WHERE s.user_id=d.reseller_id AND s.key='uplist.own-dns' AND x.value->>'name'=d.name AND x.value->>'url'=d.url LIMIT 1);
UPDATE public.own_dns SET legacy_id=id::text WHERE legacy_id IS NULL;
CREATE UNIQUE INDEX own_dns_reseller_legacy ON public.own_dns(reseller_id, legacy_id);
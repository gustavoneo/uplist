ALTER TABLE public.profiles ALTER COLUMN migrated_to_relational SET DEFAULT true;

UPDATE public.profiles p
SET migrated_to_relational = true
WHERE NOT p.migrated_to_relational
  AND NOT EXISTS (
    SELECT 1 FROM public.user_store s
    WHERE s.user_id = p.id
      AND s.key IN ('toolpro.clients', 'toolpro.own-dns', 'toolpro.dns')
      AND jsonb_typeof(s.value) = 'array'
      AND jsonb_array_length(s.value) > 0
  );
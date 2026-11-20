CREATE OR REPLACE FUNCTION public.reseller_list_invites()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
 WITH me AS (SELECT auth.uid() AS uid, public.reseller_own_master_id() AS mid, public.is_uplist_owner() AS owner),
 v AS (
  SELECT i.id, i.master_id, i.invitee_id, i.created_at, i.expires_at, i.responded_at,
   CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END AS status,
   (SELECT p.email FROM public.reseller_masters m JOIN public.profiles p ON p.id = m.user_id WHERE m.id = i.master_id) AS master_email,
   (SELECT p.email FROM public.profiles p WHERE p.id = i.invitee_id) AS invitee_email
  FROM public.reseller_invites i, me
  WHERE me.uid IS NOT NULL AND (me.owner OR i.invitee_id = me.uid OR (me.mid IS NOT NULL AND i.master_id = me.mid))
 )
 SELECT jsonb_build_object(
  'sent', coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'invitee_email',invitee_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v, me WHERE me.mid IS NOT NULL AND v.master_id = me.mid), '[]'::jsonb),
  'received', coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'master_email',master_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v, me WHERE v.invitee_id = me.uid), '[]'::jsonb),
  'all', CASE WHEN (SELECT owner FROM me) THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'master_email',master_email,'invitee_email',invitee_email,'created_at',created_at,'expires_at',expires_at,'responded_at',responded_at) ORDER BY created_at DESC) FROM v), '[]'::jsonb) ELSE '[]'::jsonb END
 )
$function$;
REVOKE ALL ON FUNCTION public.reseller_list_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_list_invites() TO authenticated;
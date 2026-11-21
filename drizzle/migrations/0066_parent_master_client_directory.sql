CREATE OR REPLACE FUNCTION public.reseller_sub_client_directory() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'email',p.email,'name',a.display_name,'phone',a.contact_phone,
  'plan',a.plan,'status',a.status,'valid_until',a.valid_until,'trial_until',a.trial_until,
  'created_at',a.created_at,'responsibleName',coalesce(s.display_name,sp.email,'Sub-revenda')
 ) ORDER BY a.created_at DESC),'[]'::jsonb)
 FROM public.reseller_masters parent
 JOIN public.reseller_masters s ON s.parent_master_id=parent.id
 JOIN public.reseller_accounts a ON a.master_id=s.id AND a.archived_at IS NULL
 LEFT JOIN public.profiles p ON p.id=a.reseller_id
 LEFT JOIN public.profiles sp ON sp.id=s.user_id
 WHERE auth.uid() IS NOT NULL AND parent.user_id=auth.uid() AND parent.status='active' AND parent.parent_master_id IS NULL
$$;
REVOKE ALL ON FUNCTION public.reseller_sub_client_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reseller_sub_client_directory() TO authenticated;
COMMENT ON FUNCTION public.reseller_sub_client_directory() IS 'Read-only projected commercial client directory for the active direct parent Master; no IPTV credentials, payment details or write permissions.';
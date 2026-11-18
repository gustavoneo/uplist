CREATE TABLE public.panel_sync_state (
 connection_id uuid PRIMARY KEY REFERENCES public.panel_servers(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 next_sync_at timestamptz,
 claim_id uuid,
 health jsonb,
 recovery_after timestamptz
);
GRANT SELECT ON public.panel_sync_state TO authenticated;
GRANT ALL ON public.panel_sync_state TO service_role;
ALTER TABLE public.panel_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY panel_sync_owner_read ON public.panel_sync_state FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE FUNCTION public.reserve_panel_sync(_owner uuid, _connection uuid, _recovery boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.panel_sync_state; t timestamptz := clock_timestamp(); token uuid := gen_random_uuid();
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.panel_servers WHERE id = _connection AND user_id = _owner) THEN RAISE EXCEPTION 'Connection not found'; END IF;
 INSERT INTO public.panel_sync_state(connection_id,user_id) VALUES (_connection,_owner) ON CONFLICT (connection_id) DO NOTHING;
 SELECT * INTO s FROM public.panel_sync_state WHERE connection_id = _connection AND user_id = _owner FOR UPDATE;
 IF _recovery THEN
  IF s.recovery_after > t THEN RETURN jsonb_build_object('allowed',false); END IF;
  UPDATE public.panel_sync_state SET recovery_after = t + interval '30 minutes' WHERE connection_id = _connection;
  RETURN jsonb_build_object('allowed',true);
 END IF;
 IF s.next_sync_at > t THEN RETURN jsonb_build_object('allowed',false,'nextSyncAt',s.next_sync_at,'health',s.health); END IF;
 UPDATE public.panel_sync_state SET next_sync_at = t + interval '30 minutes',claim_id = token WHERE connection_id = _connection;
 RETURN jsonb_build_object('allowed',true,'claimId',token,'nextSyncAt',t + interval '30 minutes','health',s.health);
END $$;
REVOKE ALL ON FUNCTION public.reserve_panel_sync(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_panel_sync(uuid,uuid,boolean) TO service_role;
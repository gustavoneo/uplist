CREATE TABLE public.panel_servers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
 engine text NOT NULL CHECK (engine IN ('sigma','koffice','progestor')),
 panel_url text NOT NULL CHECK (char_length(panel_url) <= 300),
 session_ciphertext text,
 session_binding text,
 connected_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.panel_servers TO authenticated;
GRANT ALL ON public.panel_servers TO service_role;
ALTER TABLE public.panel_servers ENABLE ROW LEVEL SECURITY;
CREATE POLICY panel_servers_owner ON public.panel_servers FOR ALL TO authenticated USING (user_id = auth.uid() AND public.uplist_feature_enabled('paineis')) WITH CHECK (user_id = auth.uid() AND public.uplist_feature_enabled('paineis'));
CREATE INDEX panel_servers_owner_idx ON public.panel_servers(user_id, created_at);
INSERT INTO public.panel_servers (id,user_id,name,engine,panel_url,session_ciphertext,session_binding,connected_at) SELECT id,user_id,'ProGestor','progestor','https://progestor.net',session_ciphertext,'progestor',connected_at FROM public.panel_connections;
COMMENT ON TABLE public.panel_connections IS 'DEPRECATED: replaced by panel_servers; retained for rollback and old published clients.';
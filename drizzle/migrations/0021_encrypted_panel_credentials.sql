CREATE UNIQUE INDEX IF NOT EXISTS panel_servers_id_user_id_key ON public.panel_servers(id,user_id);
CREATE TABLE public.panel_credentials (
 connection_id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 username text NOT NULL,
 password_ciphertext text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (connection_id,user_id) REFERENCES public.panel_servers(id,user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.panel_credentials TO authenticated;
GRANT ALL ON public.panel_credentials TO service_role;
ALTER TABLE public.panel_credentials ENABLE ROW LEVEL SECURITY;
CREATE POLICY panel_credentials_owner ON public.panel_credentials FOR ALL TO authenticated USING (user_id = auth.uid() AND public.uplist_feature_enabled('paineis')) WITH CHECK (user_id = auth.uid() AND public.uplist_feature_enabled('paineis'));
COMMENT ON COLUMN public.panel_credentials.password_ciphertext IS 'AES-256-GCM ciphertext bound to owner and connection; never plaintext or exposed through application responses.';
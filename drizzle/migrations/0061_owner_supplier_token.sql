CREATE TABLE public.owner_integration_secrets(
  provider text PRIMARY KEY CHECK (provider IN ('gerencia-clientes')),
  token_ciphertext text NOT NULL,
  token_hint text NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.owner_integration_secrets TO service_role;
ALTER TABLE public.owner_integration_secrets ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.owner_integration_secrets IS 'Service-only encrypted Owner integration tokens; accessed by server functions after Owner verification.';
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ row: null as null | { token_ciphertext: string } }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: m.row, error: null }) }; return q; } } }));
import { readGerenciaToken, sealGerenciaToken } from "./gerencia-token.server";
beforeEach(() => { vi.stubEnv("PANEL_CREDENTIAL_SECRET", "test-key"); vi.stubEnv("GERENCIA_CLIENTES_TOKEN", "env-token"); m.row = null; });
it("uses the token pasted in Owner settings before the reserve secret", async () => {
  m.row = { token_ciphertext: await sealGerenciaToken("pasted-token") };
  expect(await readGerenciaToken()).toEqual({ token: "pasted-token", source: "painel" });
});
it("falls back to the reserve secret when nothing was pasted", async () => {
  expect(await readGerenciaToken()).toEqual({ token: "env-token", source: "reserva" });
});

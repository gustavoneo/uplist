import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ owner: { user_id: "owner-id" } as { user_id: string } | null, role: "", saved: null as unknown, saveError: false, providerError: false }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: (table: string) => {
  if (table === "user_roles") return { select: () => ({ eq: (_: string, role: string) => { m.role = role; return { maybeSingle: async () => ({ data: role === "owner" ? m.owner : null, error: null }) }; } }) };
  return { upsert: async (value: unknown) => { if (!m.saveError) m.saved = value; return { error: m.saveError ? {} : null }; } };
} } }));
vi.mock("./gerencia-clientes.server", () => ({ gerenciaRequest: async () => { if (m.providerError) throw new Error("refused"); return { success: true, data: [{ slug: "app", price: 10 }] }; } }));
vi.mock("./gerencia-token.server", () => ({ sealGerenciaToken: async () => "encrypted-only", GERENCIA_PROVIDER: "gerencia-clientes" }));
import { acceptRenewedToken } from "./gerencia-renewal.server";
const fetchMock = vi.fn(async () => new Response("ok"));
const fresh = () => { const sec = Math.floor(Date.now() / 1000); return `e30.${btoa(JSON.stringify({ iat: sec, exp: sec + 604800 })).replace(/=+$/, "")}.signature`; };
beforeEach(() => { m.owner = { user_id: "owner-id" }; m.saved = null; m.saveError = false; m.providerError = false; fetchMock.mockClear(); vi.stubGlobal("fetch", fetchMock); vi.stubEnv("NTFY_TOPIC", "private-test-topic"); });
it("resolves the stored lowercase Owner role and saves encrypted only after supplier verification", async () => {
  expect((await acceptRenewedToken(fresh())).ok).toBe(true);
  expect(m.role).toBe("owner");
  expect(m.saved).toMatchObject({ provider: "gerencia-clientes", updated_by: "owner-id", token_ciphertext: "encrypted-only" });
});
it("keeps the old token when the supplier rejects the renewed one and alerts the Owner", async () => {
  m.providerError = true;
  expect(await acceptRenewedToken(fresh())).toEqual({ ok: false, error: "fornecedor_recusou" });
  expect(m.saved).toBeNull(); expect(fetchMock).toHaveBeenCalledOnce();
});
it("reports a missing Owner without writing", async () => {
  m.owner = null;
  expect(await acceptRenewedToken(fresh())).toEqual({ ok: false, error: "owner_indisponivel" });
  expect(m.saved).toBeNull(); expect(fetchMock).toHaveBeenCalledOnce();
});
it("alerts on failed encrypted save rather than silently losing renewal", async () => {
  m.saveError = true;
  expect(await acceptRenewedToken(fresh())).toEqual({ ok: false, error: "falha_ao_salvar" });
  expect(m.saved).toBeNull(); expect(fetchMock).toHaveBeenCalledOnce();
});
it("rejects invalid tokens before querying the provider or writing", async () => {
  expect(await acceptRenewedToken("invalid")).toEqual({ ok: false, error: "token_invalido" });
  expect(m.saved).toBeNull();
});

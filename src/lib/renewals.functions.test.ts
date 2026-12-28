import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ assert: vi.fn(), rpc: vi.fn() }));
vi.mock("./renewals.server", () => ({ assertRenewalsEnabled: m.assert }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (v: unknown) => v;
  const b = { middleware: () => b, inputValidator: (fn: typeof validate) => { validate = fn; return b; }, handler: (fn: (arg: unknown) => unknown) => (arg?: { data: unknown }) => fn({ data: validate(arg?.data), context: { userId: "client", supabase: { rpc: m.rpc } } }) };
  return b;
} }));
import { admitRenewal } from "./renewals.functions";
import { createClientPix } from "./master-pix.functions";
beforeEach(() => { m.assert.mockReset().mockResolvedValue(undefined); m.rpc.mockReset(); });
it("admits payment links and reminders only when the server allows them", async () => {
  await expect(admitRenewal()).resolves.toEqual({ ok: true });
  expect(m.assert).toHaveBeenCalledOnce();
});
it("rejects disabled checkout and reminders with the exact message", async () => {
  m.assert.mockRejectedValue(new Error("Renovações desativadas pelo administrador."));
  await expect(admitRenewal()).rejects.toThrow("Renovações desativadas pelo administrador.");
});
it("blocks Pix before creating an order or contacting Mercado Pago", async () => {
  m.assert.mockRejectedValue(new Error("Renovações desativadas pelo administrador."));
  await expect(createClientPix({ data: { plan: "start", requestId: "00000000-0000-4000-8000-000000000001" } })).rejects.toThrow("Renovações desativadas pelo administrador.");
  expect(m.rpc).not.toHaveBeenCalled();
});
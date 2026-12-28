import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mock.rpc } }));
import { assertRenewalsEnabled, readRenewalsEnabled, rememberRenewals } from "./renewals.server";
beforeEach(() => { mock.rpc.mockReset().mockResolvedValue({ error: null }); });
it("checks the server-held switch with no Central request", async () => {
  await assertRenewalsEnabled();
  expect(mock.rpc).toHaveBeenCalledWith("central_assert_renewals");
});
it("returns the exact blocking message", async () => {
  mock.rpc.mockResolvedValue({ error: { message: "Renovações desativadas pelo administrador." } });
  await expect(assertRenewalsEnabled()).rejects.toThrow("Renovações desativadas pelo administrador.");
});
it("cannot bypass a failed server check", async () => {
  mock.rpc.mockResolvedValue({ error: { message: "unavailable" } });
  await expect(assertRenewalsEnabled()).rejects.toThrow("Não foi possível verificar");
});
it("records the observation timestamp to prevent older responses undoing a block", async () => {
  await rememberRenewals(false, "2026-12-28T12:00:00Z");
  expect(mock.rpc).toHaveBeenCalledWith("central_set_renewals", { _enabled: false, _observed_at: "2026-12-28T12:00:00Z" });
});
it("reads false from the authenticated shared cache", async () => {
  const q = { select: () => q, eq: () => q, single: async () => ({ data: { renewals_enabled: false }, error: null }) };
  await expect(readRenewalsEnabled({ from: () => q })).resolves.toBe(false);
});
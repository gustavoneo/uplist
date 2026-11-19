import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ role: null as { role: string } | null, roleError: null as { message: string } | null, rpc: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (value: unknown) => value;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data), context: { userId: "owner", supabase: { rpc: m.rpc, from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: m.role, error: m.roleError }) }; return q; } } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { deleteResellerMaster, removeResellerClient } from "./reseller.functions";
const masterId = "00000000-0000-4000-8000-0000000000a1";
beforeEach(() => { vi.clearAllMocks(); m.role = null; m.roleError = null; m.rpc.mockResolvedValue({ error: null }); });
it.each([null, { role: "master" }, { role: "reseller" }])("rejects non-Owner removal before the delete function", async (role) => {
  m.role = role;
  await expect(deleteResellerMaster({ data: { masterId } })).rejects.toThrow("Owner");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("deletes only the explicit Master ID through the caller's authenticated function", async () => {
  m.role = { role: "owner" };
  await expect(deleteResellerMaster({ data: { masterId } })).resolves.toEqual({ ok: true });
  expect(m.rpc).toHaveBeenCalledExactlyOnceWith("reseller_delete_master", { _master_id: masterId });
});
it("does not report deletion success when linked resellers block it", async () => {
  m.role = { role: "owner" }; m.rpc.mockResolvedValue({ error: { message: "Revendedores vinculados" } });
  await expect(deleteResellerMaster({ data: { masterId } })).rejects.toThrow("Revendedores vinculados");
});
it("denies a failed role lookup before deletion", async () => {
  m.role = { role: "owner" }; m.roleError = { message: "offline" };
  await expect(deleteResellerMaster({ data: { masterId } })).rejects.toThrow("permissões");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("client removal uses only the explicit account ID and caller RPC", async () => {
  await expect(removeResellerClient({ data: { accountId: masterId } })).resolves.toEqual({ ok: true });
  expect(m.rpc).toHaveBeenCalledExactlyOnceWith("reseller_remove_client", { _account_id: masterId });
});
it("client removal reports permission failures without retrying", async () => {
  m.rpc.mockResolvedValue({ error: { message: "Cliente não encontrado ou sem permissão." } });
  await expect(removeResellerClient({ data: { accountId: masterId } })).rejects.toThrow("permissão");
  expect(m.rpc).toHaveBeenCalledTimes(1);
});
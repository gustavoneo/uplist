import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ access: vi.fn(), rpc: vi.fn(), profile: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, inputValidator: () => b, handler: (fn: (args: unknown) => unknown) => (args: { data: unknown }) => fn({ data: args.data, context: { userId: "owner-a", supabase: { rpc: m.rpc, from: () => { const q = { select: () => q, eq: () => q, single: m.profile }; return q; } } } }) };
  return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./feature-access", () => ({ assertAnyFeature: m.access }));
import { readClientDirectory } from "./client-directory.functions";
import { directoryInput } from "./client-directory";
beforeEach(() => { vi.resetAllMocks(); m.profile.mockResolvedValue({ data: { migrated_to_relational: true }, error: null }); m.rpc.mockResolvedValue({ data: { groups: [], total: 0, page: 1, pageSize: 25, usage: { people: 0, macs: 0 } }, error: null }); });
it("uses the authenticated RLS RPC and never accepts a caller-selected owner", async () => {
  await readClientDirectory({ data: directoryInput.parse({ query: "BoB", page: 2 }) });
  expect(m.rpc).toHaveBeenCalledWith("customer_directory", { _query: "BoB", _app_ids: ["bob-player", "bob-premium", "bob-pro"], _app: "", _page: 2, _size: 25 });
  expect(m.access).toHaveBeenCalledWith(expect.anything(), ["clientes"]);
});
it("denied feature access prevents any directory read", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(readClientDirectory({ data: directoryInput.parse({}) })).rejects.toThrow("Denied");
  expect(m.profile).not.toHaveBeenCalled(); expect(m.rpc).not.toHaveBeenCalled();
});
it("does not fall back to an empty or legacy list on relational read failure", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: "failed" } });
  await expect(readClientDirectory({ data: directoryInput.parse({}) })).rejects.toThrow("Não foi possível carregar seus clientes");
});
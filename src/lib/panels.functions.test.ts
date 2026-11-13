import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ allowed: false, from: vi.fn(), rpc: vi.fn(), login: vi.fn(), read: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validate(args.data), context: { userId: "owner-a", supabase: { from: m.from, rpc: m.rpc } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./progestor.server", () => ({ loginProgestor: m.login, readProgestor: m.read }));
import { connectPanel, disconnectPanel, getPanelConnection, getPanelCustomers } from "./panels.functions";
beforeEach(() => { vi.clearAllMocks(); m.allowed = false; m.rpc.mockImplementation(async () => ({ data: m.allowed, error: null })); });
it("denies every panel operation before reading credentials or contacting a provider", async () => {
  await expect(getPanelConnection()).rejects.toThrow("não está liberada");
  await expect(disconnectPanel()).rejects.toThrow("não está liberada");
  await expect(getPanelCustomers({ data: { page: 1, search: "" } })).rejects.toThrow("não está liberada");
  await expect(connectPanel({ data: { panelId: "progestor", username: "test", password: "test" } })).rejects.toThrow("não está liberada");
  expect(m.from).not.toHaveBeenCalled(); expect(m.login).not.toHaveBeenCalled(); expect(m.read).not.toHaveBeenCalled();
});
it("connection metadata is scoped to the authenticated account and excludes ciphertext", async () => {
  m.allowed = true;
  const select = vi.fn(), eq = vi.fn();
  const q = { select, eq, maybeSingle: async () => ({ data: { panel_id: "progestor", connected_at: "2026-11-13" }, error: null }) };
  select.mockReturnValue(q); eq.mockReturnValue(q); m.from.mockReturnValue(q);
  expect(await getPanelConnection()).toEqual({ panel_id: "progestor", connected_at: "2026-11-13" });
  expect(eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(select).toHaveBeenCalledWith("panel_id,connected_at");
});
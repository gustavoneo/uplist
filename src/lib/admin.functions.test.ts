import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ role: null as { role: string } | null, roleError: null as unknown, adminFrom: vi.fn(), from: vi.fn(), rpc: vi.fn(), writes: vi.fn(), rows: [] as unknown[], published: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validate(args.data), context: { userId: "owner-a", supabase: { from: m.from, rpc: m.rpc } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.adminFrom } }));
import { getMasterDashboard, saveAnnouncement, saveAreaSetting, getPublishedAnnouncements, saveUserFeature, recordFeatureVisit, savePanelTypeSetting, saveOfficeBridge } from "./admin.functions";
beforeEach(() => {
  vi.clearAllMocks(); m.role = null; m.roleError = null; m.rows = [];
  m.rpc.mockResolvedValue({ data: { activeToday: 0, active30Days: 0, visits30Days: 0, ranking: [], daily: [], accounts: [] }, error: null });
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: (...args: unknown[]) => { if (table === "admin_announcements") m.published(...args); return q; }, maybeSingle: async () => ({ data: m.role, error: m.roleError }), order: () => q, limit: () => q,
      delete: () => { m.writes("delete"); return q; }, update: (payload: unknown) => { m.writes("update", payload); return q; }, insert: (payload: unknown) => { m.writes("insert", payload); return q; }, upsert: (payload: unknown) => { m.writes("upsert", payload); return q; }, single: async () => ({ data: { id: "saved" }, error: null }), then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: m.rows, error: null, count: 0 }).then(resolve) };
    return q;
  });
  m.adminFrom.mockImplementation(() => { const q = { select: () => q, order: () => q, limit: () => q, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], count: 0, error: null }).then(resolve) }; return q; });
});
it("denies global account reads before loading privileged queries", async () => {
  await expect(getMasterDashboard()).rejects.toThrow("Acesso exclusivo do Master.");
  expect(m.adminFrom).not.toHaveBeenCalled();
});
it("ordinary users cannot change the Office bridge URL", async () => {
  await expect(saveOfficeBridge({ data: { url: "https://new-bridge.trycloudflare.com" } })).rejects.toThrow("Acesso exclusivo do Master.");
  expect(m.writes).not.toHaveBeenCalled();
});
it("Master saves the replacement bridge with authenticated attribution", async () => {
  m.role = { role: "master" };
  await saveOfficeBridge({ data: { url: "https://new-bridge.trycloudflare.com/" } });
  expect(m.writes).toHaveBeenCalledWith("upsert", { key: "office_bridge_url", value: "https://new-bridge.trycloudflare.com", updated_by: "owner-a" });
});
it("denies announcement changes for ordinary accounts", async () => {
  await expect(saveAnnouncement({ data: { title: "Aviso", body: "Mensagem", published: true } })).rejects.toThrow();
  expect(m.writes).not.toHaveBeenCalled();
});
it("denies settings changes for ordinary accounts", async () => {
  await expect(saveAreaSetting({ data: { area: "clientes", enabled: false } })).rejects.toThrow();
  expect(m.writes).not.toHaveBeenCalled();
});
it("ordinary accounts cannot activate Koffice", async () => {
  await expect(savePanelTypeSetting({ data: { area: "panel-type:koffice", enabled: true } })).rejects.toThrow("Acesso exclusivo do Master.");
  expect(m.writes).not.toHaveBeenCalled();
});
it("Master can activate and deactivate each panel type with attributed writes", async () => {
  m.role = { role: "master" };
  for (const area of ["panel-type:koffice", "panel-type:sigma", "panel-type:progestor"] as const) {
    for (const enabled of [true, false]) {
      await savePanelTypeSetting({ data: { area, enabled } });
      expect(m.writes).toHaveBeenCalledWith("upsert", { area, enabled, updated_by: "owner-a" });
    }
  }
});
it("does not perform privileged reads on a failed role check", async () => {
  m.role = { role: "master" }; m.roleError = new Error("offline");
  await expect(getMasterDashboard()).rejects.toThrow();
  expect(m.adminFrom).not.toHaveBeenCalled();
});
it("saves a Master announcement as the authenticated owner", async () => {
  m.role = { role: "master" };
  await expect(saveAnnouncement({ data: { title: "Aviso", body: "Mensagem", published: true } })).resolves.toEqual({ success: true });
  expect(m.writes).toHaveBeenCalledWith("insert", { title: "Aviso", body: "Mensagem", published: true, created_by: "owner-a" });
});
it("withdraws an announcement through a Master-authorized update", async () => {
  m.role = { role: "master" };
  await saveAnnouncement({ data: { id: "11111111-1111-4111-8111-111111111111", title: "Aviso", body: "Mensagem", published: false } });
  expect(m.writes).toHaveBeenCalledWith("update", { title: "Aviso", body: "Mensagem", published: false });
});
it("saves area availability with the authenticated Master as author", async () => {
  m.role = { role: "master" };
  await saveAreaSetting({ data: { area: "clientes", enabled: false } });
  expect(m.writes).toHaveBeenCalledWith("upsert", { area: "clientes", enabled: false, updated_by: "owner-a" });
});
it("Master can shut down panel access globally", async () => {
  m.role = { role: "master" };
  await saveAreaSetting({ data: { area: "paineis", enabled: false } });
  expect(m.writes).toHaveBeenCalledWith("upsert", { area: "paineis", enabled: false, updated_by: "owner-a" });
});
it("ordinary account notices filter out drafts", async () => {
  await getPublishedAnnouncements();
  expect(m.published).toHaveBeenCalledWith("published", true);
});
it("Master dashboard returns audit history and only safe account fields", async () => {
  m.role = { role: "master" };
  const result = await getMasterDashboard();
  expect(result.audit).toEqual([]);
  expect(m.adminFrom).toHaveBeenCalledWith("profiles");
  expect(m.adminFrom).not.toHaveBeenCalledWith("user_store");
});
it("ordinary users cannot change another account's features", async () => {
  await expect(saveUserFeature({ data: { userId: "11111111-1111-4111-8111-111111111111", area: "clientes", enabled: true } })).rejects.toThrow("Acesso exclusivo do Master.");
  expect(m.writes).not.toHaveBeenCalled();
});
it("Master saves an individual release attributed to the signed-in author", async () => {
  m.role = { role: "master" };
  await saveUserFeature({ data: { userId: "11111111-1111-4111-8111-111111111111", area: "clientes", enabled: true } });
  expect(m.writes).toHaveBeenCalledWith("upsert", { user_id: "11111111-1111-4111-8111-111111111111", area: "clientes", enabled: true, updated_by: "owner-a" });
});
it("Master restores general defaults by removing only an override", async () => {
  m.role = { role: "master" };
  await saveUserFeature({ data: { userId: "11111111-1111-4111-8111-111111111111", area: "clientes", enabled: null } });
  expect(m.writes).toHaveBeenCalledWith("delete");
  expect(m.from).toHaveBeenCalledWith("admin_user_features");
});
it("Master can grant Migração to a specific account without granting the X3 panel", async () => {
  m.role = { role: "master" };
  await saveUserFeature({ data: { userId: "11111111-1111-4111-8111-111111111111", area: "migracao", enabled: true } });
  expect(m.writes).toHaveBeenCalledWith("upsert", { user_id: "11111111-1111-4111-8111-111111111111", area: "migracao", enabled: true, updated_by: "owner-a" });
});
it("usage recording accepts only an area and delegates ownership to authenticated SQL", async () => {
  await recordFeatureVisit({ data: { area: "clientes" } });
  expect(m.rpc).toHaveBeenCalledWith("record_feature_visit", { _area: "clientes" });
  expect(() => recordFeatureVisit({ data: { area: "clientes", userId: "other" } } as never)).toThrow();
});
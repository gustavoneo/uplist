import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), central: vi.fn(), profile: {} as Record<string, unknown> }));
const renewal = vi.hoisted(() => ({ read: vi.fn(), remember: vi.fn() }));
vi.mock("./renewals.server", () => ({ readRenewalsEnabled: renewal.read, rememberRenewals: renewal.remember }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, handler: (fn: (input: unknown) => unknown) => () => fn({ context: { userId: "test-user", claims: { email: "test@example.test" }, supabase: { rpc: m.rpc } } }) };
  return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from, auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: {}, created_at: "2026-11-18T00:00:00Z" } } }) } } } }));
vi.mock("./central.server", () => ({ centralRequest: m.central, centralMessage: (_: unknown, fallback: string) => fallback }));
import { checkLicense } from "./license.functions";
beforeEach(() => {
  vi.clearAllMocks();
  renewal.read.mockResolvedValue(true);
  renewal.remember.mockResolvedValue(undefined);
  m.rpc.mockResolvedValue({ data: null, error: null });
  m.profile = { email: "test@example.test", license_token: "direct-token", trial_ends_at: null };
  const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: m.profile, error: null }), update: () => q, then: (resolve: (x: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) };
  m.from.mockReturnValue(q);
  m.central.mockResolvedValue({ ok: true, data: { valid: true, status: "active", plan_name: "UpList Pro", expires_at: "2026-12-18T00:00:00Z" } });
});
it.each(["owner", "commercial_master", "commercial_reseller"])("%s is resolved before any direct token/trial call", async (model) => {
  m.rpc.mockResolvedValue({ data: { model, scope: model === "commercial_master" ? "management" : "app", valid: true, status: "active", device_limit: null }, error: null });
  expect(await checkLicense()).toMatchObject({ model, trial: false, token: null });
  expect(m.central).not.toHaveBeenCalled();
  expect(m.from).not.toHaveBeenCalled();
});
it("identity errors fail closed without direct provisioning", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
  await expect(checkLicense()).rejects.toThrow();
  expect(m.central).not.toHaveBeenCalled();
});
it("existing direct token still verifies through Forgent", async () => {
  expect(await checkLicense()).toMatchObject({ model: "direct", valid: true, token: "direct-token", plan_name: "UpList Pro" });
  expect(m.central).toHaveBeenCalledWith("licenses/verify", { token: "direct-token" });
});
it("stores the switch with the existing verification, without another Central call", async () => {
  renewal.read.mockResolvedValue(false);
  m.central.mockResolvedValue({ ok: true, data: { valid: true, renewals_enabled: false, expires_at: "2027-01-01" } });
  expect(await checkLicense()).toMatchObject({ valid: true, renewals_enabled: false, expires_at: "2027-01-01" });
  expect(m.central).toHaveBeenCalledTimes(1);
  expect(renewal.remember).toHaveBeenCalledWith(false, expect.any(String));
});
it("commercial clients use the shared switch without calling Central", async () => {
  m.rpc.mockResolvedValue({ data: { model: "commercial_reseller", scope: "app", valid: true, status: "active", device_limit: 50 }, error: null });
  renewal.read.mockResolvedValue(false);
  expect(await checkLicense()).toMatchObject({ valid: true, renewals_enabled: false });
  expect(m.central).not.toHaveBeenCalled();
});
it("unverified direct customers still require WhatsApp before their trial", async () => {
  m.profile = { email: "test@example.test", license_token: null };
  expect(await checkLicense()).toMatchObject({ valid: false, needsPhone: true });
  expect(m.central).not.toHaveBeenCalled();
});
it("verified direct customers still receive their existing trial provisioning", async () => {
  m.profile = { email: "test@example.test", license_token: null, phone: "11987654321", phone_verified_at: "2026-11-18T00:00:00Z", phone_verification_id: "verified-id" };
  m.central.mockResolvedValueOnce({ ok: true, data: { success: true, token: "trial-token", trial_ends_at: "2026-11-21T00:00:00Z" } }).mockResolvedValueOnce({ ok: true, data: { valid: true, status: "active", expires_at: "2026-11-21T00:00:00Z" } });
  expect(await checkLicense()).toMatchObject({ model: "direct", token: "trial-token", trial: true });
  expect(m.central).toHaveBeenCalledWith("licenses/provision", expect.objectContaining({ trial_days: 3, verification_id: "verified-id" }));
});
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ rpc: vi.fn(), resolveLocal: vi.fn(), readRenewals: vi.fn() }));

vi.mock("./renewals.server", () => ({ readRenewalsEnabled: m.readRenewals }));
vi.mock("./subscriptions.server", () => ({ resolveLocalLicense: m.resolveLocal }));
vi.mock("./ntfy.server", () => ({ notifyNewClientOnce: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = {
      middleware: () => b,
      handler: (fn: (input: unknown) => unknown) => () =>
        fn({ context: { userId: "test-user", claims: { email: "test@example.test" }, supabase: { rpc: m.rpc } } }),
    };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

import { checkLicense } from "./license.functions";

beforeEach(() => {
  vi.clearAllMocks();
  m.readRenewals.mockResolvedValue(true);
  m.rpc.mockResolvedValue({ data: null, error: null });
  m.resolveLocal.mockResolvedValue({
    model: "direct",
    scope: "app",
    valid: true,
    allowed: true,
    status: "active",
    plan_id: "pro",
    plan_name: "UpLIST Pro",
    expires_at: "2027-01-18T00:00:00Z",
    renewals_enabled: true,
    token: null,
    offline: false,
    trial: false,
    message: "",
  });
});

it.each(["owner", "commercial_master", "commercial_reseller"])("%s is resolved before direct local license lookup", async (model) => {
  m.rpc.mockResolvedValue({
    data: { model, scope: model === "commercial_master" ? "management" : "app", valid: true, status: "active", device_limit: null },
    error: null,
  });
  expect(await checkLicense()).toMatchObject({ model, trial: false, token: null });
  expect(m.resolveLocal).not.toHaveBeenCalled();
});

it("identity errors fail closed without direct provisioning", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
  await expect(checkLicense()).rejects.toThrow();
  expect(m.resolveLocal).not.toHaveBeenCalled();
});

it("direct customers resolve purely from the local database", async () => {
  const result = await checkLicense();
  expect(result).toMatchObject({ model: "direct", valid: true, plan_name: "UpLIST Pro" });
  expect(m.resolveLocal).toHaveBeenCalledTimes(1);
});

it("commercial clients respect the local global renewal toggle", async () => {
  m.rpc.mockResolvedValue({
    data: { model: "commercial_reseller", scope: "app", valid: true, status: "active", device_limit: 50 },
    error: null,
  });
  m.readRenewals.mockResolvedValue(false);
  expect(await checkLicense()).toMatchObject({ valid: true, renewals_enabled: false });
  expect(m.resolveLocal).not.toHaveBeenCalled();
});
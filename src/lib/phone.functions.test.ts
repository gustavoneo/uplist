import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  sendText: vi.fn(),
  evoConfigured: vi.fn(),
  profile: {} as Record<string, unknown>,
  dup: null as { id: string } | null,
  update: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator = (input: unknown) => input;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validator) => {
        validator = fn;
        return builder;
      },
      handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) =>
        fn({
          data: validator(args.data),
          context: { userId: "account-a", supabase: { rpc: m.rpc }, claims: { email: "owner@example.test" } },
        }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./evolution.server", () => ({
  isEvolutionConfigured: m.evoConfigured,
  sendEvolutionText: m.sendText,
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: m.from },
}));

import { requestPhoneCode, checkPhoneStatus } from "./phone.functions";

beforeEach(() => {
  vi.clearAllMocks();
  m.rpc.mockResolvedValue({ data: null, error: null });
  m.evoConfigured.mockReturnValue(false);
  m.profile = { phone_verified_at: null };
  m.dup = null;

  const query = {
    select: () => query,
    eq: () => query,
    neq: () => query,
    not: () => query,
    is: () => query,
    limit: () => query,
    single: async () => ({ data: m.profile, error: null }),
    maybeSingle: async () => ({ data: m.dup, error: null }),
    update: m.update,
    upsert: () => Promise.resolve({ error: null }),
    delete: () => query,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
  };
  m.update.mockReturnValue(query);
  m.from.mockReturnValue(query);
});

it("confirms phone locally when Evolution API key is not configured", async () => {
  const r = await requestPhoneCode({ data: { phone: "(11) 98765-4321" } });
  expect(r).toMatchObject({ success: true, mode: "local", verified: true });
  expect(m.update.mock.calls[0]?.[0]).toMatchObject({ phone: "11987654321" });
});

it("sends a 6-digit OTP via Evolution API when configured", async () => {
  m.evoConfigured.mockReturnValue(true);
  m.sendText.mockResolvedValue(undefined);
  const r = await requestPhoneCode({ data: { phone: "(11) 98765-4321" } });
  expect(r).toMatchObject({ success: true, mode: "evolution" });
  expect(m.sendText).toHaveBeenCalledWith("11987654321", expect.stringContaining("código de verificação"));
});

it("rejects duplicate verified phone numbers across accounts", async () => {
  m.dup = { id: "other-account" };
  const r = await requestPhoneCode({ data: { phone: "11987654321" } });
  expect(r).toMatchObject({ success: false });
  expect(m.update).not.toHaveBeenCalled();
});

it.each(["owner", "commercial_master", "commercial_reseller"])("%s cannot invoke direct trial confirmation", async (model) => {
  m.rpc.mockResolvedValue({ data: { model }, error: null });
  expect((await requestPhoneCode({ data: { phone: "11987654321" } })).success).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});

it("reports local phone verification status", async () => {
  m.profile = { phone_verified_at: "2026-12-01T00:00:00Z" };
  expect(await checkPhoneStatus()).toEqual({ verified: true, expired: false });
});

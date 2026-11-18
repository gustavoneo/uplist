import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ role: "owner", roleError: null as unknown, from: vi.fn(), eq: vi.fn(), gte: vi.fn(), lte: vi.fn(), range: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data: unknown }) => fn({ data: validate(args.data), context: { userId: "owner", supabase: { from: m.from } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { getUsageInsights } from "./usage-insights.functions";
beforeEach(() => {
  vi.clearAllMocks(); m.role = "owner"; m.roleError = null;
  m.range.mockResolvedValue({ data: [], error: null });
  m.from.mockImplementation(() => {
    const q = { select: () => q, eq: (...args: unknown[]) => { m.eq(...args); return q; }, maybeSingle: async () => ({ data: { role: m.role }, error: m.roleError }), gte: (...args: unknown[]) => { m.gte(...args); return q; }, lte: (...args: unknown[]) => { m.lte(...args); return q; }, order: () => q, range: m.range };
    return q;
  });
});
it("blocks ordinary and commercial Master accounts before reading customer usage", async () => {
  for (const role of ["user", "master", "reseller"]) {
    m.role = role;
    await expect(getUsageInsights({ data: { userId: null, days: 30 } })).rejects.toThrow("Acesso exclusivo do Owner.");
  }
  expect(m.from).not.toHaveBeenCalledWith("feature_usage_daily");
});
it("refuses reads when Owner role verification fails", async () => {
  m.roleError = new Error("offline");
  await expect(getUsageInsights({ data: { userId: null, days: 30 } })).rejects.toThrow();
  expect(m.range).not.toHaveBeenCalled();
});
it("applies explicit account and inclusive UTC period filters through caller RLS", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(`${today}T00:00:00Z`); start.setUTCDate(start.getUTCDate() - 6);
  const userId = "11111111-1111-4111-8111-111111111111";
  await getUsageInsights({ data: { userId, days: 7 } });
  expect(m.eq).toHaveBeenCalledWith("user_id", userId);
  expect(m.gte).toHaveBeenCalledWith("day", start.toISOString().slice(0, 10));
  expect(m.lte).toHaveBeenCalledWith("day", today);
});
it("collects subsequent pages instead of silently truncating busy accounts", async () => {
  const row = { user_id: "a", area: "clientes", day: "2026-11-18", visits: 2 };
  m.range.mockResolvedValueOnce({ data: Array.from({ length: 1000 }, () => row), error: null }).mockResolvedValueOnce({ data: [row], error: null });
  const result = await getUsageInsights({ data: { userId: null, days: 30 } });
  expect(result).toHaveLength(1001);
  expect(m.range).toHaveBeenNthCalledWith(2, 1000, 1999);
});
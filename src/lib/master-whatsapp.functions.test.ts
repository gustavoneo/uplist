import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ active: true, own: true, update: vi.fn(), eq: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (input: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validate(args.data), context: { userId: "master-user", supabase: { from: () => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: m.own ? { id: "own-master" } : null }), single: async () => ({ data: { status: m.active ? "active" : "suspended", contact_phone: "11999998888" } }) }; return q;
  } } } }) }; return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => {
  const q = { update: m.update, eq: m.eq, select: () => q, single: async () => ({ data: { contact_phone: "(11)99999-8888" } }) };
  m.update.mockReturnValue(q); m.eq.mockReturnValue(q); return q;
} } }));
import { saveMasterWhatsapp } from "./master-pix.functions";
beforeEach(() => { vi.clearAllMocks(); m.active = true; m.own = true; });
it("writes only the authenticated Master's phone without changing payment or entitlement", async () => {
  await saveMasterWhatsapp({ data: { phone: "11999998888" } });
  expect(m.update).toHaveBeenCalledWith({ contact_phone: "(11)99999-8888" });
  expect(m.eq).toHaveBeenCalledWith("id", "own-master");
  expect(m.eq).toHaveBeenCalledWith("user_id", "master-user");
});
it("rejects a non-Master without a write", async () => {
  m.own = false;
  await expect(saveMasterWhatsapp({ data: { phone: "11999998888" } })).rejects.toThrow("Acesso exclusivo");
  expect(m.update).not.toHaveBeenCalled();
});
it("rejects a suspended Master without a write", async () => {
  m.active = false;
  await expect(saveMasterWhatsapp({ data: { phone: "11999998888" } })).rejects.toThrow("Masters ativos");
  expect(m.update).not.toHaveBeenCalled();
});
it("rejects incomplete numbers on the server", async () => {
  expect(() => saveMasterWhatsapp({ data: { phone: "1199" } })).toThrow();
  expect(m.update).not.toHaveBeenCalled();
});
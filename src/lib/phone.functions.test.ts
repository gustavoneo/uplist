import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ request: vi.fn(), from: vi.fn(), rpc: vi.fn(), profile: {} as Record<string, unknown>, update: vi.fn(), single: vi.fn(), maybe: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validator = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validator) => { validator = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validator(args.data), context: { userId: "account-a", supabase: { rpc: m.rpc }, claims: { email: "owner@example.test" } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from, auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: { phone: "11999999999" }, created_at: "2026-11-12T00:00:00Z" } } }) } } } }));
vi.mock("./central.server", () => ({ centralRequest: m.request, centralMessage: (data: { message?: string }, fallback: string) => data.message || fallback }));
import { requestPhoneCode, checkPhoneStatus } from "./phone.functions";
import { checkLicense } from "./license.functions";

beforeEach(() => {
  vi.clearAllMocks();
  m.rpc.mockResolvedValue({ data: null, error: null });
  m.profile = { phone_verified_at: null, email: "owner@example.test", license_token: null, phone_verification_id: "owned-id", phone: "11987654321", phone_code_sent_at: "2026-11-12T12:00:00Z" };
  m.single.mockImplementation(async () => ({ data: m.profile, error: null }));
  m.maybe.mockImplementation(async () => ({ data: m.profile, error: null }));
  const query = { select: () => query, eq: vi.fn(() => query), is: () => query, or: () => query, single: m.single, maybeSingle: m.maybe, update: m.update, upsert: () => query, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) };
  m.update.mockReturnValue(query);
  m.from.mockReturnValue(query);
});

it("requests a reverse code with phone and email and returns code + link", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { verification_id: "v1", code: "UPL-48291", wa_link: "https://wa.me/5511999999999?text=old-code", expires_in: 600 } });
  const r = await requestPhoneCode({ data: { phone: "(11)98765-4321" } });
  expect(m.request).toHaveBeenCalledWith("phone/request-code", { phone: "11987654321", email: "owner@example.test" });
  expect(r).toMatchObject({ success: true, code: "UPL-48291", waLink: "https://wa.me/5511999999999?text=Meu+c%C3%B3digo+de+cadastro+no+UpList%3A+UPL-48291" });
  expect(m.update.mock.calls[0]?.[0]).toMatchObject({ phone: "11987654321", phone_verification_id: "v1" });
});

it("requests a code for the supplied eight-digit WhatsApp without adding a ninth digit", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { verification_id: "v2", code: "UPL-48291", wa_link: "https://wa.me/5511999999999" } });
  const r = await requestPhoneCode({ data: { phone: "(62) 9958-9616" } });
  expect(m.request).toHaveBeenCalledWith("phone/request-code", { phone: "6299589616", email: "owner@example.test" });
  expect(r.success).toBe(true);
  expect(m.update.mock.calls[0]?.[0]).toMatchObject({ phone: "6299589616", phone_verification_id: "v2" });
});

it("shows the in-use message on 409", async () => {
  m.request.mockResolvedValue({ ok: false, status: 409, data: {} });
  const r = await requestPhoneCode({ data: { phone: "11987654321" } });
  expect(r.message).toBe("Este número já está cadastrado em outra conta.");
});

it("preserves Central's phone_incomplete message without saving a verification", async () => {
  m.request.mockResolvedValue({ ok: false, status: 409, data: { code: "phone_incomplete", message: "Confira seu DDD e o nono dígito." } });
  const r = await requestPhoneCode({ data: { phone: "11911113118" } });
  expect(r).toEqual({ success: false, message: "Confira seu DDD e o nono dígito." });
  expect(m.update).not.toHaveBeenCalled();
});

it("polls status with the server-stored id and saves verification", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { verified: true } });
  const r = await checkPhoneStatus();
  expect(m.request).toHaveBeenCalledWith("phone/status?verification_id=owned-id", undefined, "GET");
  expect(r.verified).toBe(true);
  expect(m.update.mock.calls[0]?.[0]).toHaveProperty("phone_verified_at");
});

it("reports expired codes without saving", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { verified: false, expired: true } });
  const r = await checkPhoneStatus();
  expect(r).toEqual({ verified: false, expired: true });
  expect(m.update).not.toHaveBeenCalled();
});
it.each(["owner", "commercial_master", "commercial_reseller"])("%s cannot invoke direct trial confirmation", async (model) => {
  m.rpc.mockResolvedValue({ data: { model }, error: null });
  expect((await requestPhoneCode({ data: { phone: "11987654321" } })).success).toBe(false);
  expect((await checkPhoneStatus()).verified).toBe(false);
  expect(m.request).not.toHaveBeenCalled();
  expect(m.update).not.toHaveBeenCalled();
});
it("commercial identity errors cannot call direct trial confirmation", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: "offline" } });
  expect((await requestPhoneCode({ data: { phone: "11987654321" } })).success).toBe(false);
  expect(m.request).not.toHaveBeenCalled();
});

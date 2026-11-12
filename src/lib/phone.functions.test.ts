import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ request: vi.fn(), from: vi.fn(), profile: {} as Record<string, unknown>, update: vi.fn(), single: vi.fn(), maybe: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validator = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validator) => { validator = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validator(args.data), context: { userId: "account-a", claims: { email: "owner@example.test" } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from, auth: { admin: { getUserById: async () => ({ data: { user: { user_metadata: { phone: "11999999999" }, created_at: "2026-11-12T00:00:00Z" } } }) } } } }));
vi.mock("./central.server", () => ({ centralRequest: m.request, centralMessage: (data: { message?: string }, fallback: string) => data.message || fallback }));
import { sendPhoneCode, verifyPhoneCode } from "./phone.functions";
import { checkLicense } from "./license.functions";

beforeEach(() => {
  vi.clearAllMocks();
  m.profile = { email: "owner@example.test", license_token: null, phone_verification_id: "owned-id", phone: "11987654321", phone_code_sent_at: "2026-11-12T12:00:00Z" };
  m.single.mockImplementation(async () => ({ data: m.profile, error: null }));
  m.maybe.mockImplementation(async () => ({ data: m.profile, error: null }));
  const query = { select: () => query, eq: vi.fn(() => query), is: () => query, or: () => query, single: m.single, maybeSingle: m.maybe, update: m.update, upsert: () => query, then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve) };
  m.update.mockReturnValue(query);
  m.from.mockReturnValue(query);
});

it("sends digits and authenticated email to Central, saving the account-owned verification id", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { success: true, verification_id: "new-id" } });
  const result = await sendPhoneCode({ data: { phone: "(11)98765-4321" } });
  expect(m.request).toHaveBeenCalledWith("phone/send-code", { phone: "11987654321", email: "owner@example.test" });
  expect(m.update).toHaveBeenCalledWith({ phone: "11987654321", phone_verification_id: "new-id" });
  expect(result.success).toBe(true);
  expect(Date.parse(result.retryAt ?? "") - Date.parse(m.update.mock.calls[0]?.[0].phone_code_sent_at)).toBe(60000);
});

it("enforces the 60-second cooldown before contacting Central", async () => {
  m.profile["phone_code_sent_at"] = new Date().toISOString();
  m.maybe.mockResolvedValue({ data: null, error: null });
  const result = await sendPhoneCode({ data: { phone: "11987654321" } });
  expect(result.success).toBe(false);
  expect(Date.parse(result.retryAt ?? "") - Date.parse(String(m.profile["phone_code_sent_at"]))).toBe(60000);
  expect(m.request).not.toHaveBeenCalled();
});

it.each([409, 429, 502])("returns Central send errors without storing verification on HTTP %s", async (status) => {
  m.request.mockResolvedValue({ ok: false, status, data: { message: `send-${status}` } });
  expect(await sendPhoneCode({ data: { phone: "11987654321" } })).toMatchObject({ success: false, message: `send-${status}` });
  expect(m.update).toHaveBeenCalledTimes(1);
});

it("verifies only the server-stored id and persists the phone returned by Central", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { success: true, phone: "5511987654321" } });
  expect(await verifyPhoneCode({ data: { code: "123456" } })).toMatchObject({ success: true });
  expect(m.request).toHaveBeenCalledWith("phone/verify-code", { verification_id: "owned-id", code: "123456" });
  expect(m.update).toHaveBeenCalledWith({ phone: "5511987654321", phone_verified_at: expect.any(String) });
});

it.each(["wrong", "expired", "too_many"])("does not mark the profile verified for %s", async (error) => {
  m.request.mockResolvedValue({ ok: false, status: 400, data: { error, message: `verify-${error}` } });
  expect(await verifyPhoneCode({ data: { code: "123456" } })).toMatchObject({ success: false, message: `verify-${error}` });
  expect(m.update).not.toHaveBeenCalled();
});

it("does not provision a trial based on an unverified metadata phone", async () => {
  expect(await checkLicense()).toMatchObject({ valid: false, needsPhone: true, phoneVerified: false });
  expect(m.request).not.toHaveBeenCalled();
});

it("provisions only with the verified profile phone and verification id", async () => {
  m.profile["phone_verified_at"] = "2026-11-12T12:00:00Z";
  m.request.mockResolvedValueOnce({ ok: true, status: 200, data: { success: true, token: "license-token" } }).mockResolvedValueOnce({ ok: true, status: 200, data: { valid: true } });
  expect(await checkLicense()).toMatchObject({ token: "license-token", valid: true });
  expect(m.request).toHaveBeenCalledWith("licenses/provision", expect.objectContaining({ phone: "11987654321", verification_id: "owned-id", trial_days: 3 }));
});

it("keeps the gate closed when provisioning returns 409 phone_in_use", async () => {
  m.profile["phone_verified_at"] = "2026-11-12T12:00:00Z";
  m.request.mockResolvedValue({ ok: false, status: 409, data: { error: "phone_in_use" } });
  expect(await checkLicense()).toMatchObject({ valid: false, needsPhone: true, phoneVerified: true, message: "Este número já usou o período de teste" });
});

it("keeps existing licensed accounts on their verify path without phone confirmation", async () => {
  m.profile["license_token"] = "existing-token";
  m.request.mockResolvedValue({ ok: true, status: 200, data: { valid: true } });
  expect(await checkLicense()).toMatchObject({ valid: true, token: "existing-token" });
  expect(m.request).toHaveBeenCalledTimes(1);
  expect(m.request).toHaveBeenCalledWith("licenses/verify", { token: "existing-token" });
});

it("does not call Central again for an already verified profile", async () => {
  m.profile["phone_verified_at"] = "2026-11-12T12:00:00Z";
  expect(await verifyPhoneCode({ data: { code: "123456" } })).toMatchObject({ success: true });
  expect(m.request).not.toHaveBeenCalled();
});

it("rejects codes that are not exactly six digits", () => {
  expect(() => verifyPhoneCode({ data: { code: "12345" } })).toThrow();
  expect(() => verifyPhoneCode({ data: { code: "1234567" } })).toThrow();
  expect(m.request).not.toHaveBeenCalled();
});

it("never unlocks a new trial when Central provisioning is unavailable", async () => {
  m.profile["phone_verified_at"] = "2026-11-12T12:00:00Z";
  m.request.mockRejectedValue(new Error("offline"));
  expect(await checkLicense()).toMatchObject({ valid: false, needsPhone: true, phoneVerified: true, token: null });
});

it("does not accept a verification id supplied by the browser", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { success: true, phone: "11987654321" } });
  const untrustedInput = { code: "123456", verification_id: "another-account-id" };
  await verifyPhoneCode({ data: untrustedInput });
  expect(m.request).toHaveBeenCalledWith("phone/verify-code", { verification_id: "owned-id", code: "123456" });
});

it("does not report success when the verification persistence loses a resend race", async () => {
  m.request.mockResolvedValue({ ok: true, status: 200, data: { success: true, phone: "11987654321" } });
  m.maybe.mockResolvedValue({ data: null, error: null });
  expect(await verifyPhoneCode({ data: { code: "123456" } })).toMatchObject({ success: false });
});
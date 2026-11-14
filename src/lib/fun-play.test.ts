import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { formatMac, isValidMac } from "./iptv";

const mocks = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn(), validate: undefined as undefined | ((data: unknown) => unknown) }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: (validate: (data: unknown) => unknown) => { mocks.validate = validate; return chain; }, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: mocks.access }));
import { portalAction, type PortalInput } from "./portal.functions";

const mac = "SR:UN:NZ:QM:91:2J";
const call = (data: Partial<PortalInput> = {}) => {
  if (!mocks.validate) throw new Error("Missing portal validator");
  return (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
    data: mocks.validate({ appId: "fun-play", action: "login", mac, key: "sample-key", ...data }), context: { supabase: {} },
  });
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("accepts Vanessa's exact non-hexadecimal MAC through formatting and authenticated portal validation", async () => {
  expect(formatMac(mac)).toBe("SR:UN:NZ:QM:91:2J");
  expect(isValidMac(mac)).toBe(true);
  mocks.fetch.mockResolvedValueOnce(respond({ error: false, message: { mac, auth_type: "device_key" } }))
    .mockResolvedValueOnce(respond({ error: false, message: "eyJsample-access-token" }));
  expect(await call({ key: " sample-key " })).toMatchObject({ ok: true, token: "eyJsample-access-token" });
  expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.funplays.app/api/validate_mac?mac=SR%3AUN%3ANZ%3AQM%3A91%3A2J");
  expect(mocks.fetch.mock.calls[1]?.[0]).toBe("https://api.funplays.app/api/login_by_mac");
  expect(JSON.parse(mocks.fetch.mock.calls[1]?.[1].body)).toEqual({ mac: "SR:UN:NZ:QM:91:2J", key: "sample-key" });
});

it("preserves a recognized-MAC Device Key refusal without accepting a session or retrying login", async () => {
  mocks.fetch.mockResolvedValueOnce(respond({ error: false, message: { mac, auth_type: "device_key" } }))
    .mockResolvedValueOnce(respond({ error: true, message: "Device Key incorreta" }, 401));
  expect(await call()).toEqual({ ok: false, error: "Device Key incorreta" });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});

it("preserves an upstream outage rather than reporting the recognized MAC as invalid", async () => {
  mocks.fetch.mockResolvedValueOnce(respond({ error: false, message: { mac } }))
    .mockResolvedValueOnce(respond({}, 503));
  expect(await call()).toEqual({ ok: false, error: "O portal do aplicativo está temporariamente indisponível. Tente novamente mais tarde." });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});

it("enforces account access before calling FunPlay", async () => {
  mocks.access.mockRejectedValue(new Error("Área desativada"));
  await expect(call()).rejects.toThrow("Área desativada");
  expect(mocks.fetch).not.toHaveBeenCalled();
});
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: mocks.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { needsDeviceKey } from "./portal-drivers";

const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
  data: { appId: "focox-play", mac: "D4:8D:26:CF:2F:66", ...data }, context: { supabase: {} },
});
const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("FocoX Play needs only the MAC and accepts the portal's exists confirmation", async () => {
  expect(needsDeviceKey("focox-play")).toBe(false);
  mocks.fetch.mockResolvedValue(respond({ error: false, message: { id: 1, exists: true } }));
  expect(await call({ action: "login" })).toMatchObject({ ok: true });
  expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.appacesso.com/api/validate_mac?mac=d4%3A8d%3A26%3Acf%3A2f%3A66");
});
it("FocoX Play sends name, mac and url once to playlist_with_mac", async () => {
  mocks.fetch.mockResolvedValue(respond({ error: false, message: "Success", status: 200 }));
  expect(await call({ action: "save", token: "upload:mac", playlist: { name: "Sala", url: "http://x.com/get.php" } })).toEqual({ ok: true });
  const [url, request] = mocks.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.appacesso.com/api/playlist_with_mac");
  expect(Object.fromEntries(request.body.entries())).toEqual({ name: "Sala", mac: "d4:8d:26:cf:2f:66", url: "http://x.com/get.php" });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
const host = "https://iboxxplayer.com";
const mac = "94:8D:4B:0B:2D:C2";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "ibo-xplayer", mac, ...data }, context: { supabase: {} } });
const response = (body: unknown) => new Response(JSON.stringify(body));
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("is available for playlist upload", () => { expect(enabledApps().some((a) => a.id === "ibo-xplayer")).toBe(true); });
it("logs in with uppercase MAC, device key, captcha and token", async () => {
  m.fetch.mockResolvedValue(response({ token: "sample-bearer-token" }));

  expect(await call({ action: "login", key: "233458", captcha: "ez", captchaToken: "cap" })).toMatchObject({ ok: true, token: "sample-bearer-token" });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/frontend/device/login`);
  expect(JSON.parse(m.fetch.mock.calls[0]?.[1].body)).toEqual({ mac_address: mac, device_key: "233458", captcha: "EZ", token: "cap" });
});
it("saves a playlist once with the confirmed device ID", async () => {
  m.fetch.mockImplementation(async (url: string) => url.endsWith("/frontend/device") ? response({ device: { _id: "dev1", mac_address: mac } }) : response({ status: "success" }));
  expect(await call({ action: "save", token: "bearer", playlist: { name: "Play TV", url: "http://x/get.php" } as never })).toMatchObject({ ok: true });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/frontend/device/savePlaylist`);
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toMatchObject({ device_id: "dev1", current_playlist_url_id: -1, playlist_name: "Play TV", playlist_url: "http://x/get.php", playlist_type: "general" });
  expect(m.fetch).toHaveBeenCalledTimes(2);
});

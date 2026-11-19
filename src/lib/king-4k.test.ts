import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { needsCaptcha, needsCaptchaPerSave, needsDeviceKey, isUploadOnlyApp } from "./portal-drivers";
const host = "https://king4kplayer.com";
const mac = "94:8d:4b:0b:2d:c2";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "king-4k", mac, ...data }, context: { supabase: {} } });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("asks only for the MAC and a code on each send", () => {
  expect(enabledApps().some((a) => a.id === "king-4k")).toBe(true);
  expect(needsDeviceKey("king-4k")).toBe(false);
  expect(needsCaptcha("king-4k")).toBe(false);
  expect(needsCaptchaPerSave("king-4k")).toBe(true);
  expect(isUploadOnlyApp("king-4k")).toBe(true);
});
it("connects without contacting the portal", async () => {
  expect(await call({ action: "login" })).toMatchObject({ ok: true, token: "upload:" });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("sends once with uppercase MAC, code and token", async () => {
  m.fetch.mockResolvedValue(new Response(JSON.stringify({ status: "success" })));
  expect(await call({ action: "save", token: "upload:", captcha: "7f", captchaToken: "cap", playlist: { name: "PlayTV", url: "http://x/get.php" } as never })).toMatchObject({ ok: true });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/frontend/device/savePlaylistByMacOnly`);
  expect(m.fetch.mock.calls[0]?.[1].headers["X-Site-Key"]).toBe("king4k");
  expect(JSON.parse(m.fetch.mock.calls[0]?.[1].body)).toEqual({ mac_address: "94:8D:4B:0B:2D:C2", current_playlist_url_id: -1, playlist_name: "PlayTV", playlist_url: "http://x/get.php", captcha: "7F", token: "cap" });
});
it("refuses to send without a code", async () => {
  expect(await call({ action: "save", token: "upload:", playlist: { name: "A", url: "http://x/a" } as never })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});

import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { needsCaptcha } from "./portal-drivers";
const host = "https://bobtvpremium.com";
const mac = "aa:bb:cc:dd:ee:ff";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "bob-premium", mac, ...data }, context: { supabase: {} } });
const response = (body: unknown) => new Response(JSON.stringify(body));
const device = () => response({ status: "success", device: { _id: "sample-device", mac_address: mac } });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables BOB PREMIUM with automatic captcha reading", async () => {
  expect(enabledApps().filter((a) => a.id === "bob-premium")).toHaveLength(1);
  expect(needsCaptcha("bob-premium")).toBe(true);
  m.fetch.mockResolvedValue(response({ svg: '<svg width="100" width="100"></svg>', token: "sample-captcha" }));
  expect(await call({ action: "captcha" })).toMatchObject({ ok: true, captchaToken: "sample-captcha" });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/frontend/captcha/generate`);
});
it("logs in using the documented captcha token fields and returns the bearer", async () => {
  m.fetch.mockResolvedValue(response({ token: "sample-bearer-token", device: { _id: "sample-device" } }));
  expect(await call({ action: "login", key: "sample-key", captcha: "ab", captchaToken: "sample-captcha" })).toMatchObject({ ok: true, token: "sample-bearer-token" });
  expect(JSON.parse(m.fetch.mock.calls[0]?.[1].body)).toEqual({ mac_address: mac, device_key: "sample-key", captcha: "AB", token: "sample-captcha" });
});
it("reads playlists by POST with the device ID confirmed against the MAC", async () => {
  m.fetch.mockResolvedValueOnce(device()).mockResolvedValueOnce(response({ playlists: [{ _id: "p", playlist_name: "Sala", playlist_url: "https://example.com/list" }] }));
  expect(await call({ action: "list", token: "sample-bearer" })).toMatchObject({ ok: true, playlists: [{ id: "p", name: "Sala" }] });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/frontend/device/playlists`);
  expect(m.fetch.mock.calls[1]?.[1].method).toBe("POST");
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toEqual({ device_id: "sample-device" });
});
it("adds lists with numeric protection and the exact documented fields", async () => {
  m.fetch.mockResolvedValueOnce(device()).mockResolvedValueOnce(response({ status: "success" }));
  expect(await call({ action: "save", token: "sample-bearer", playlist: { name: "Sala", url: "https://example.com/list", pin: "1234" } })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/frontend/device/savePlaylist`);
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toEqual({ device_id: "sample-device", current_playlist_url_id: -1, playlist_url: "https://example.com/list", playlist_name: "Sala", username: "", password: "", playlist_type: "general", provider_email: "", provider_number: "", protect: 1, xml_url: "", pin: "1234" });
});
it("edits in place with PUT and deletes using the bound device and PIN", async () => {
  m.fetch.mockImplementation(async (url: string) => url.endsWith('/frontend/device') ? device() : response({ status: "success" }));
  await call({ action: "save", token: "sample-bearer", pin: "4321", playlist: { id: "p", name: "Sala", url: "https://example.com/list", pin: "1234" } });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/frontend/device/editPlaylist/p`);
  expect(m.fetch.mock.calls[1]?.[1].method).toBe("PUT");
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toMatchObject({ device_id: "sample-device", currentPin: "4321", is_protected: 1, url: "https://example.com/list" });
  await call({ action: "delete", token: "sample-bearer", playlistId: "p", pin: "1234" });
  expect(JSON.parse(m.fetch.mock.calls[3]?.[1].body)).toEqual({ device_id: "sample-device", pin: "1234" });
});
it("blocks writes for a mismatched device without trying the write endpoint", async () => {
  m.fetch.mockResolvedValue(response({ device: { _id: "other", mac_address: "11:22:33:44:55:66" } }));
  expect(await call({ action: "save", token: "sample-bearer", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("never repeats an uncertain write and denies account access before provider requests", async () => {
  m.fetch.mockResolvedValueOnce(device()).mockRejectedValueOnce(new Error("Connection closed"));
  expect(await call({ action: "save", token: "sample-bearer", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(2);
  m.access.mockRejectedValueOnce(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).toHaveBeenCalledTimes(2);
});
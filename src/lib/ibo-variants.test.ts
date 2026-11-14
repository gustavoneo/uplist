import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));

import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { getDriver, needsCaptcha, needsDeviceKey, externalPortal } from "./portal-drivers";

const call = (appId: string, data: Partial<PortalInput>) =>
  (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
    data: { appId, mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} },
  });
const response = (body: unknown) => new Response(JSON.stringify(body));
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

for (const appId of ["ibo-player-pro", "ibo-pro-player"]) {
  it(`${appId} uses exactly the IBO PLAYER integration and remains unique in the picker`, () => {
    expect(enabledApps().filter(a => a.id === appId)).toHaveLength(1);
    expect(getDriver(appId)).toEqual(getDriver("ibo-player"));
    expect(needsCaptcha(appId)).toBe(true);
    expect(needsDeviceKey(appId)).toBe(true);
    expect(externalPortal(appId)).toBeUndefined();
  });
  it(`${appId} generates captcha and connects through the IBO host`, async () => {
    m.fetch.mockResolvedValueOnce(response({ svg: '<svg width="10" height="10"></svg>', token: "captcha-token" }))
      .mockResolvedValueOnce(response({ token: "test-session-token" }));
    expect(await call(appId, { action: "captcha" })).toMatchObject({ ok: true, captchaToken: "captcha-token" });
    expect(m.fetch.mock.calls[0]?.[0]).toBe("https://iboplayer.com/frontend/captcha/generate");
    expect(await call(appId, { action: "login", key: "sample-key", captcha: "abcd", captchaToken: "captcha-token" })).toMatchObject({ ok: true, token: "test-session-token" });
    const [url, request] = m.fetch.mock.calls[1] ?? [];
    expect(url).toBe("https://iboplayer.com/frontend/device/login");
    expect(JSON.parse(request.body)).toEqual({ mac_address: "aa:bb:cc:dd:ee:ff", device_key: "sample-key", captcha: "ABCD", token: "captcha-token", captcha_token: "captcha-token" });
  });
  it(`${appId} reads, creates, edits and deletes through the shared IBO contract`, async () => {
    m.fetch.mockResolvedValueOnce(response({ playlists: [{ id: "list-1", name: "Sala", url: "https://example.com/list" }] }))
      .mockImplementation(() => Promise.resolve(response({ success: true })));
    expect(await call(appId, { action: "list", token: "test-session-token" })).toMatchObject({ ok: true, playlists: [{ id: "list-1" }] });
    expect(m.fetch.mock.calls[0]?.[0]).toBe("https://iboplayer.com/frontend/device/playlists");
    expect(await call(appId, { action: "save", token: "test-session-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toEqual({ ok: true });
    const [url, request] = m.fetch.mock.calls[1] ?? [];
    expect(url).toBe("https://iboplayer.com/frontend/device/savePlaylist");
    expect(JSON.parse(request.body)).toEqual({ current_playlist_url_id: -1, playlist_url: "https://example.com/list", playlist_name: "Sala", username: "", password: "", playlist_type: "general", protect: "false", xml_url: "", pin: "" });
    expect(request.headers.Authorization).toBe("Bearer test-session-token");
    expect(await call(appId, { action: "save", token: "test-session-token", playlist: { id: "list-1", name: "Quarto", url: "https://example.com/new" } })).toEqual({ ok: true });
    expect(JSON.parse(m.fetch.mock.calls[2]?.[1].body).current_playlist_url_id).toBe("list-1");
    expect(await call(appId, { action: "delete", token: "test-session-token", playlistId: "list-1" })).toEqual({ ok: true });
    expect(m.fetch.mock.calls[3]?.[0]).toBe("https://iboplayer.com/frontend/device/deletePlayListUrl/list-1");
    expect(m.fetch.mock.calls[3]?.[1].method).toBe("DELETE");
    expect(m.fetch).toHaveBeenCalledTimes(4);
  });
  it(`${appId} never retries an uncertain send`, async () => {
    m.fetch.mockRejectedValue(new Error("Connection closed"));
    expect(await call(appId, { action: "save", token: "test-session-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
    expect(m.fetch).toHaveBeenCalledTimes(1);
  });
  it(`${appId} checks account access before calling the provider`, async () => {
    m.access.mockRejectedValue(new Error("Denied"));
    await expect(call(appId, { action: "captcha" })).rejects.toThrow("Denied");
    expect(m.fetch).not.toHaveBeenCalled();
  });
}

it("does not change the separate ibosol variant", () => {
  expect(getDriver("ibo-player-pro-ibosol")).toBeUndefined();
  expect(externalPortal("ibo-player-pro-ibosol")).toBe("https://iboproapp.com");
});
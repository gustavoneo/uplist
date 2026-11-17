import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { needsCaptcha, needsDeviceKey } from "./portal-drivers";
const host = "https://ativeplay-production-production.up.railway.app/api";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "ibo-smarters", mac: "aa:bb:cc:dd:ee:ff", ...data }, context: { supabase: {} } });
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables the existing app identity with Device Key and no captcha", async () => {
  expect(enabledApps().filter(a => a.id === "ibo-smarters")).toHaveLength(1);
  expect(needsDeviceKey("ibo-smarters")).toBe(true);
  expect(needsCaptcha("ibo-smarters")).toBe(false);
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("connects with the official MAC/deviceKey contract on the fixed host", async () => {
  m.fetch.mockResolvedValue(response({ token: "sample-device-token" }));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "sample-device-token" });
  const [url, req] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe(`${host}/web/device/login`);
  expect(JSON.parse(req.body)).toEqual({ mac: "AA:BB:CC:DD:EE:FF", deviceKey: "sample-key" });
  expect(req).toMatchObject({ method: "POST", redirect: "manual", headers: { Origin: "https://ibosmartersplayer.com", Referer: "https://ibosmartersplayer.com/" } });
  expect(req.headers.Authorization).toBeUndefined();
});
it("rejects unsuccessful or redirected login even if a token is present", async () => {
  m.fetch.mockResolvedValue(response({ token: "sample-device-token" }, 302));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: false });
});
it("reads the confirmed device and reveals only unprotected non-provider playlists", async () => {
  m.fetch.mockResolvedValueOnce(response({ mac: "aa:bb:cc:dd:ee:ff", playlists: [{ id: "p1", name: "Sala", protected: false }, { id: "p2", name: "PIN", protected: true }] }))
    .mockResolvedValueOnce(response({ name: "Sala", url: "https://example.com/list" }));
  expect(await call({ action: "list", token: "sample-device-token" })).toMatchObject({ ok: true, playlists: [
    { id: "p1", name: "Sala", url: "https://example.com/list", protected: false }, { id: "p2", name: "PIN", url: "", protected: true },
  ] });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/web/device/me`);
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/web/device/playlists/p1/reveal`);
  expect(m.fetch.mock.calls[1]?.[1]).toMatchObject({ method: "POST", redirect: "manual", headers: { Authorization: "Bearer sample-device-token" } });
});
it("rejects a mismatched session device before revealing playlists", async () => {
  m.fetch.mockResolvedValue(response({ mac: "11:22:33:44:55:66", playlists: [{ id: "p1" }] }));
  expect(await call({ action: "list", token: "sample-device-token" })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("sends the captured register-direct fields once and requires provider success", async () => {
  m.fetch.mockResolvedValueOnce(response({ success: true, playlistHash: "sample-hash" }))
    .mockResolvedValueOnce(response({ success: true, id: "new1" })).mockResolvedValueOnce(response({ success: true }));
  expect(await call({ action: "save", token: "sample-device-token", playlist: { name: " Sala ", url: "https://example.com/list" } })).toEqual({ ok: true });
  const [url, req] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe(`${host}/playlist/register-direct`);
  expect(req).toMatchObject({ method: "POST", redirect: "manual" });
  expect(JSON.parse(req.body)).toEqual({ mac: "AA:BB:CC:DD:EE:FF", playlistName: "Sala", playlistUrl: "https://example.com/list" });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/playlist/associate`);
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toEqual({ mac: "AA:BB:CC:DD:EE:FF", playlistHash: "sample-hash" });
  expect(m.fetch.mock.calls[2]?.[0]).toBe(`${host}/web/device/playlists/new1/select`);
  m.fetch.mockReset();
  m.fetch.mockResolvedValue(response({ message: "unknown" }));
  expect(await call({ action: "save", token: "sample-device-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
});
it("uses PATCH with current and new PINs for edits, and DELETE for removal", async () => {
  m.fetch.mockImplementation(async () => response({ success: true }));
  expect(await call({ action: "save", token: "sample-device-token", pin: "1234", playlist: { id: "p/1", name: "Sala", url: "https://example.com/list", pin: "5678" } })).toEqual({ ok: true });
  const [url, req] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe(`${host}/web/device/playlists/p%2F1`);
  expect(req.method).toBe("PATCH");
  expect(JSON.parse(req.body)).toEqual({ name: "Sala", url: "https://example.com/list", pin: "1234", protect: true, newPin: "5678" });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/web/device/playlists/p%2F1/select`);
  expect(await call({ action: "delete", token: "sample-device-token", playlistId: "p1", pin: "1234" })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[2]?.[1].method).toBe("DELETE");
  expect(JSON.parse(m.fetch.mock.calls[2]?.[1].body)).toEqual({ pin: "1234" });
});
it("never retries rejected, redirected or uncertain playlist sends", async () => {
  for (const result of [response({ success: false }), response({ success: true }, 302), new Error("Connection closed")]) {
    m.fetch.mockReset();
    if (result instanceof Error) m.fetch.mockRejectedValue(result); else m.fetch.mockResolvedValue(result);
    expect(await call({ action: "save", token: "sample-device-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
    expect(m.fetch).toHaveBeenCalledTimes(1);
  }
});
it("accepts the existing playlist PIN used by DNS changes and the playlist editor", async () => {
  m.fetch.mockImplementation(async () => response({ success: true }));
  expect(await call({ action: "save", token: "sample-device-token", playlist: { id: "p1", name: "Sala", url: "https://example.com/list", pin: "1234" } })).toEqual({ ok: true });
  expect(JSON.parse(m.fetch.mock.calls[0]?.[1].body)).toMatchObject({ pin: "1234", newPin: "1234" });
});
it("checks feature access and session before any provider action", async () => {
  expect(await call({ action: "save", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});it("reports an expired 30-minute session clearly", async () => {
  m.fetch.mockResolvedValue(response({ message: "jwt expired" }, 401));
  expect(await call({ action: "delete", token: "old", playlistId: "p1" })).toMatchObject({ ok: false, error: expect.stringContaining("expirou") });
});

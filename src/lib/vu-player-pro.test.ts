import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { getDriver, needsCaptcha, needsDeviceKey } from "./portal-drivers";
const host = "https://vuplayer.pro";
const mac = "aa:bb:cc:dd:ee:ff";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "vu-player-pro", mac, ...data }, context: { supabase: {} } });
const detail = (overrides: Record<string, unknown> = {}) => ({ success: true, device: { mac_address: mac, expire_date: "2027-01-01" }, playlists: [{ _id: "p1", playlist_name: "Sala", url: "https://example.com/list", is_protected: 0 }], ...overrides });
const json = (body: unknown, headers?: Record<string, string>) => new Response(JSON.stringify(body), headers ? { headers } : {});
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables one VU PLAYER PRO entry on its fixed host with key and no captcha", () => {
  expect(enabledApps().filter(a => a.id === "vu-player-pro")).toHaveLength(1);
  expect(getDriver("vu-player-pro")).toEqual({ host, family: "vu", macCase: "lower" });
  expect(needsDeviceKey("vu-player-pro")).toBe(true);
  expect(needsCaptcha("vu-player-pro")).toBe(false);
});
it("confirms cookie login against the actual session device", async () => {
  m.fetch.mockResolvedValueOnce(json({ success: true }, { "Set-Cookie": "device-session=sample; HttpOnly" })).mockResolvedValueOnce(json(detail()));
  expect(await call({ action: "login", key: " sample-key " })).toMatchObject({ ok: true, token: "device-session=sample", expires: "2027-01-01" });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/login`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ mac_address: mac, device_key: "sample-key" });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/get-device-detail`);
  expect(m.fetch.mock.calls[1]?.[1].headers.Cookie).toBe("device-session=sample");
});
it("rejects success without a session cookie", async () => {
  m.fetch.mockResolvedValue(json({ success: true }));
  expect(await call({ action: "login", key: "key" })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("reads the official playlist fields and expiry", async () => {
  m.fetch.mockResolvedValue(json(detail()));
  expect(await call({ action: "list", token: "device-session=sample" })).toEqual({ ok: true, playlists: [{ id: "p1", name: "Sala", url: "https://example.com/list", protected: false }], expires: "2027-01-01" });
});
it("submits the documented general playlist fields exactly once after device confirmation", async () => {
  m.fetch.mockResolvedValueOnce(json(detail())).mockResolvedValueOnce(json({ success: true }));
  expect(await call({ action: "save", token: "device-session=sample", playlist: { name: "Sala", url: "https://example.com/new", pin: "1234" } })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[1]?.[0]).toBe(`${host}/save-playlist`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[1]?.[1].body))).toEqual({ playlist_id: "-1", playlist_name: "Sala", playlist_url: "https://example.com/new", protect: "1", pin: "1234", playlist_type: "general", user_name: "", password: "", is_use_device_id: "0" });
  expect(m.fetch).toHaveBeenCalledTimes(2);
});
it("edits in place and deletes with the exact documented POST identifier", async () => {
  m.fetch.mockImplementation(async (url: string) => json(url.endsWith("get-device-detail") ? detail() : { success: true }));
  await call({ action: "save", token: "device-session=sample", playlist: { id: "p1", name: "Sala", url: "https://example.com/new" } });
  expect(new URLSearchParams(m.fetch.mock.calls[1]?.[1].body).get("playlist_id")).toBe("p1");
  await call({ action: "delete", token: "device-session=sample", playlistId: "p1" });
  expect(m.fetch.mock.calls[3]?.[0]).toBe(`${host}/delete-playlist`);
  expect(m.fetch.mock.calls[3]?.[1].method).toBe("POST");
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[3]?.[1].body))).toEqual({ playlist_id: "p1" });
});
it("blocks a mismatched device before writing", async () => {
  m.fetch.mockResolvedValue(json(detail({ device: { mac_address: "11:22:33:44:55:66" } })));
  expect(await call({ action: "save", token: "device-session=sample", playlist: { name: "Sala", url: "https://example.com/new" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("blocks identifiers absent from the confirmed device", async () => {
  m.fetch.mockResolvedValue(json(detail()));
  expect(await call({ action: "delete", token: "device-session=sample", playlistId: "other" })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("checks existing protected playlist PINs without returning them", async () => {
  m.fetch.mockImplementation(async (url: string) => json(url.endsWith("get-device-detail") ? detail({ playlists: [{ _id: "p1", url: "https://example.com/list", is_protected: 1, pin: "4321" }] }) : { success: true }));
  expect(await call({ action: "delete", token: "device-session=sample", playlistId: "p1", pin: "1234" })).toMatchObject({ ok: false, error: "PIN inválido." });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(await call({ action: "delete", token: "device-session=sample", playlistId: "p1", pin: "4321" })).toEqual({ ok: true });
  expect(m.fetch).toHaveBeenCalledTimes(3);
});
it("rejects redirected writes without following or retrying", async () => {
  m.fetch.mockResolvedValueOnce(json(detail())).mockResolvedValueOnce(new Response("", { status: 302, headers: { Location: "https://example.com" } }));
  expect(await call({ action: "save", token: "device-session=sample", playlist: { name: "Sala", url: "https://example.com/new" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(2);
  expect(m.fetch.mock.calls.every(([, init]) => init.redirect === "manual")).toBe(true);
});
it("denies feature access before contacting the portal", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
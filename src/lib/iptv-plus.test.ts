import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { getDriver, needsDeviceKey } from "./portal-drivers";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "iptv-plus", mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} } });
const response = (body: unknown) => new Response(JSON.stringify(body));
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables one IPTV PLUS identity with a fixed upload-only host and required Device Key", () => {
  expect(enabledApps().filter(a => a.id === "iptv-plus")).toHaveLength(1);
  expect(getDriver("iptv-plus")).toEqual({ family: "quick", host: "https://api.iptvpluseplayer.live", macCase: "lower", uploadPage: true });
  expect(needsDeviceKey("iptv-plus")).toBe(true);
});
it("validates MAC without a login write and refuses a missing key", async () => {
  m.fetch.mockImplementation(() => Promise.resolve(response({ error: false, message: { payed: true } })));
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "upload:sample-key" });
  expect(m.fetch.mock.calls.every(([url, init]) => url === "https://api.iptvpluseplayer.live/api/validate_mac?mac=aa%3Abb%3Acc%3Add%3Aee%3Aff" && init.method === "GET")).toBe(true);
  expect(m.fetch).toHaveBeenCalledTimes(2);
});
it("sends the captured JSON fields exactly once without following redirects", async () => {
  m.fetch.mockResolvedValue(response({ error: false, message: "Playlist sent successfully" }));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: " Sala ", url: "https://example.com/list" } })).toEqual({ ok: true });
  const [url, request] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.iptvpluseplayer.live/api/device/send_playlist");
  expect(request.method).toBe("POST");
  expect(request.redirect).toBe("manual");
  expect(request.headers).toMatchObject({ Origin: "https://iptvpluseplayer.live", Referer: "https://iptvpluseplayer.live/", "Content-Type": "application/json" });
  expect(JSON.parse(request.body)).toEqual({ name: "Sala", mac: "aa:bb:cc:dd:ee:ff", device_key: "sample-key", playlist: "https://example.com/list" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("never retries uncertain sends", async () => {
  m.fetch.mockRejectedValue(new Error("Connection closed"));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("does not read, edit or delete existing TV lists through the upload page", async () => {
  expect(await call({ action: "list", token: "upload:sample-key" })).toEqual({ ok: true, playlists: [] });
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { id: "p1", name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(await call({ action: "delete", token: "upload:sample-key", playlistId: "p1" })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("checks feature access before provider requests", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
it.each([
  "iptv-plus", "fast-player", "box-player", "core-player", "brasil-iptv",
  "hd-player", "prime-iptv", "assist-plus", "dream-tv", "iptv-duplex-play",
  "iptv-ott-player", "iptv-player", "iptv-playerio", "smart-iptv-player", "ultra-player",
])("%s never falls through to full-management endpoints with a stale or foreign token", async (appId) => {
  expect(await call({ appId, action: "list", token: "old-bearer" })).toMatchObject({ ok: false });
  expect(await call({ appId, action: "delete", token: "old-bearer", playlistId: "p1" })).toMatchObject({ ok: false });
  expect(await call({ appId, action: "save", token: "old-bearer", playlist: { id: "p1", name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { hasUplistIntegration, isUploadOnlyApp, needsDeviceKey } from "./portal-drivers";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "orion-play", mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} } });
const response = (body: unknown) => new Response(JSON.stringify(body));
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables ORION PLAY and requires a Device Key for upload", async () => {
  expect(enabledApps().filter(a => a.id === "orion-play")).toHaveLength(1);
  expect(needsDeviceKey("orion-play")).toBe(true);
  expect(isUploadOnlyApp("orion-play")).toBe(true);
  expect(hasUplistIntegration("orion-play")).toBe(true);
  m.fetch.mockResolvedValue(response({ error: false, message: { payed: true } }));
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
});
it("validates MAC on the fixed official host without inventing a login", async () => {
  m.fetch.mockResolvedValue(response({ error: false, message: { payed: true } }));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "upload:sample-key" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(m.fetch.mock.calls[0]?.[0]).toBe("https://api.orionplay.pro/api/validate_mac?mac=aa%3Abb%3Acc%3Add%3Aee%3Aff");
});
it("sends the captured JSON contract once, without following redirects", async () => {
  m.fetch.mockResolvedValue(response({ error: false, message: "Playlist sent successfully" }));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: " Sala ", url: "https://example.com/list" } })).toEqual({ ok: true });
  const [url, request] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.orionplay.pro/api/device/send_playlist");
  expect(request.method).toBe("POST");
  expect(request.redirect).toBe("manual");
  expect(request.headers).toMatchObject({ Origin: "https://orionplay.pro", Referer: "https://orionplay.pro/", Authorization: "Bearer null", "Content-Type": "application/json" });
  expect(JSON.parse(request.body)).toEqual({ name: "Sala", mac: "aa:bb:cc:dd:ee:ff", device_key: "sample-key", playlist: "https://example.com/list" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("does not retry a rejected or uncertain send", async () => {
  m.fetch.mockRejectedValue(new Error("Connection closed"));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("does not claim reading, editing or deleting existing TV playlists", async () => {
  expect(await call({ action: "list", token: "upload:sample-key" })).toEqual({ ok: true, playlists: [] });
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { id: "p1", name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(await call({ action: "delete", token: "upload:sample-key", playlistId: "p1" })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("enforces account feature access before provider calls", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
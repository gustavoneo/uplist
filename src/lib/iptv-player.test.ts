import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: mocks.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { getDriver, needsDeviceKey } from "./portal-drivers";

const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
  data: { appId: "iptv-player", mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} },
});
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const playlist = { name: " Sala ", url: "https://example.com/sample.m3u" };
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("enables IPTV PLAYER without requiring Device Key while keeping other apps key-based", () => {
  expect(enabledApps().find((a) => a.id === "iptv-player")?.direct).toBe(true);
  expect(getDriver("iptv-player")?.host).toBe("https://api.iptvplayer.in");
  expect(needsDeviceKey("iptv-player")).toBe(false);
  expect(needsDeviceKey("iptv-playerio")).toBe(true);
  expect(needsDeviceKey("box-player")).toBe(true);
});
it("validates MAC without key or undocumented login", async () => {
  mocks.fetch.mockResolvedValue(respond({ error: false, message: { payed: true, mac: "aa:bb:cc:dd:ee:ff" } }));
  expect(await call({ action: "login" })).toMatchObject({ ok: true, token: "upload:mac" });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.iptvplayer.in/api/validate_mac?mac=aa%3Abb%3Acc%3Add%3Aee%3Aff");
});
it("rejects unconfirmed or mismatched MACs", async () => {
  mocks.fetch.mockResolvedValueOnce(respond({ error: true, message: "not found" }));
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
  mocks.fetch.mockResolvedValueOnce(respond({ error: false, message: { mac: "11:22:33:44:55:66" } }));
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
});
it("submits only name, mac and url once as multipart without key or bearer", async () => {
  mocks.fetch.mockResolvedValue(respond({ error: false, message: "success" }));
  expect(await call({ action: "save", token: "upload:mac", key: "ignored", playlist })).toEqual({ ok: true });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  const [url, request] = mocks.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.iptvplayer.in/api/playlist_with_mac");
  expect(request).toMatchObject({ method: "POST", redirect: "manual" });
  expect(request.headers.Authorization).toBeUndefined();
  expect(request.headers["Content-Type"]).toBeUndefined();
  expect(request.body).toBeInstanceOf(FormData);
  expect(Object.fromEntries(request.body.entries())).toEqual({ name: "Sala", mac: "aa:bb:cc:dd:ee:ff", url: playlist.url });
});
it("does not replay refused, uncertain or redirected sends", async () => {
  for (const response of [respond({ error: true }), new Error("Connection closed"), new Response(null, { status: 302, headers: { location: "https://example.com" } })]) {
    mocks.fetch.mockReset();
    if (response instanceof Error) mocks.fetch.mockRejectedValue(response);
    else mocks.fetch.mockResolvedValue(response);
    expect(await call({ action: "save", token: "upload:mac", playlist })).toMatchObject({ ok: false });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  }
});
it("does not claim remote reads, edits, deletion or PIN support", async () => {
  expect(await call({ action: "list", token: "upload:mac" })).toEqual({ ok: true, playlists: [] });
  expect(await call({ action: "save", token: "upload:mac", playlist: { ...playlist, id: "saved" } })).toMatchObject({ ok: false });
  expect(await call({ action: "delete", token: "upload:mac", playlistId: "saved" })).toMatchObject({ ok: false });
  expect(await call({ action: "save", token: "upload:mac", playlist: { ...playlist, pin: "1234" } })).toMatchObject({ ok: false });
  expect(await call({ action: "save", token: "forged-bearer", playlist })).toMatchObject({ ok: false });
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("checks feature access before contacting IPTV PLAYER", async () => {
  mocks.access.mockRejectedValue(new Error("Access denied"));
  await expect(call({ action: "login" })).rejects.toThrow("Access denied");
  expect(mocks.fetch).not.toHaveBeenCalled();
});
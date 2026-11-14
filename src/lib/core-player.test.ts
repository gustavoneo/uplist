import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: mocks.access }));
import { portalAction, type PortalInput } from "./portal.functions";

const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
  data: { appId: "core-player", mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} },
});
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("validates the MAC and creates only an upload session, without calling an undocumented login", async () => {
  mocks.fetch.mockResolvedValue(respond({ error: false, message: { payed: true, mac: "aa:bb:cc:dd:ee:ff" }, status: 200 }));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "upload:sample-key" });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.coreplayer.io/api/validate_mac?mac=aa%3Abb%3Acc%3Add%3Aee%3Aff");
});
it("sends exactly the documented JSON fields once to the official endpoint", async () => {
  mocks.fetch.mockResolvedValue(respond({ error: false, message: "Playlist sent successfully" }));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: " Sala ", url: "https://example.com/sample.m3u" } })).toEqual({ ok: true });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  const [url, request] = mocks.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.coreplayer.io/api/device/send_playlist");
  expect(request.method).toBe("POST");
  expect(request.headers).toMatchObject({ Origin: "https://coreplayer.io", Referer: "https://coreplayer.io/", Authorization: "Bearer null", "Content-Type": "application/json" });
  expect(JSON.parse(request.body)).toEqual({ name: "Sala", mac: "aa:bb:cc:dd:ee:ff", device_key: "sample-key", playlist: "https://example.com/sample.m3u" });
});
it("does not replay a rejected or uncertain playlist send", async () => {
  mocks.fetch.mockResolvedValueOnce(respond({ error: true, message: "wrong key" }));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: "Sala", url: "https://example.com/sample.m3u" } })).toMatchObject({ ok: false });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  mocks.fetch.mockRejectedValueOnce(new Error("Connection closed"));
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { name: "Sala", url: "https://example.com/sample.m3u" } })).toMatchObject({ ok: false });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});
it("does not claim remote playlist reading, editing or deletion", async () => {
  expect(await call({ action: "list", token: "upload:sample-key" })).toEqual({ ok: true, playlists: [] });
  expect(await call({ action: "save", token: "upload:sample-key", playlist: { id: "saved", name: "Sala", url: "https://example.com/sample.m3u" } })).toMatchObject({ ok: false });
  expect(await call({ action: "delete", token: "upload:sample-key", playlistId: "saved" })).toMatchObject({ ok: false });
  expect(mocks.fetch).not.toHaveBeenCalled();
});
it("checks account feature access before any Core Player request", async () => {
  mocks.access.mockRejectedValue(new Error("Access denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Access denied");
  expect(mocks.fetch).not.toHaveBeenCalled();
});
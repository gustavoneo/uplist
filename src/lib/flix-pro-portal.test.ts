import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: mocks.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { decodeFlixResponse, encodeFlixRequest } from "./flix-pro-portal";
import { enabledApps } from "./app-catalog";
import { getDriver, isUploadOnlyApp } from "./portal-drivers";
const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890";
const mac = "aa:bb:cc:dd:ee:ff";
const host = "https://api.flixproplayer.com";
const paths = { login: "6hfUGOe6WhVGR2rbp5DaygDdAq58NKCh", read: "J6fiNj1qwvmTAKnu5RTwo0RYjZAcJkOJ", save: "ZxpyVerTRPwCTyktXmyscYqFAkgU8y3V", delete: "4Vmy6j8549MFrSBnL5hFCCdxrzc8Pb8V" };
function response(value: unknown) {
  const base = btoa(unescape(encodeURIComponent(JSON.stringify(value))));
  return new Response(JSON.stringify({ data: base.slice(0, 8) + "x".repeat(20) + base.slice(8) + "iu" }));
}
function requestBody(index: number): Record<string, unknown> {
  const call = mocks.fetch.mock.calls[index];
  if (!call) throw new Error("Missing request");
  const encoded = new URLSearchParams(call[1].body).get("data");
  if (!encoded) throw new Error("Missing data");
  const offset = alphabet.indexOf(encoded.charAt(0)), size = alphabet.indexOf(encoded.charAt(1));
  const base = encoded.slice(2);
  return JSON.parse(decodeURIComponent(escape(atob(base.slice(0, offset) + base.slice(offset + size)))));
}
const fixture = (deviceMac = mac) => ({ success: true, data: { mac_address: deviceMac, app_device_id: "device-from-provider", expire_date: "2027-01-01" }, playlists: [{ _id: "p1", playlist_name: "Sala", url: "https://example.com/list", is_protected: 1, pin: "1234" }] });
const invoke = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "flix-pro-player", mac, ...data }, context: { supabase: {} } });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables the existing FLIX PRO identity with a fixed full-management driver", () => {
  expect(enabledApps().filter(a => a.id === "flix-pro-player")).toHaveLength(1);
  expect(getDriver("flix-pro-player")).toEqual({ family: "flix-pro", host, macCase: "lower" });
  expect(isUploadOnlyApp("flix-pro-player")).toBe(false);
});
it("decodes provider suffix offsets and preserves accented names", async () => {
  expect(decodeFlixResponse(await response({ success: true, name: "João" }).json())).toEqual({ success: true, name: "João" });
  const encoded = encodeFlixRequest({ name: "João" });
  const offset = alphabet.indexOf(encoded.charAt(0)), size = alphabet.indexOf(encoded.charAt(1));
  const base = encoded.slice(2);
  expect(JSON.parse(decodeURIComponent(escape(atob(base.slice(0, offset) + base.slice(offset + size)))))).toEqual({ name: "João" });
});
it.each([null, { data: "invalid!" }, { data: "x".repeat(2_000_001) }])("rejects malformed/bounded provider responses", value => {
  expect(() => decodeFlixResponse(value)).toThrow("Resposta inválida");
});
it("authenticates and verifies the returned session against the device MAC", async () => {
  mocks.fetch.mockResolvedValueOnce(response({ success: true, token: "fixture-token" })).mockResolvedValueOnce(response(fixture()));
  expect(await invoke({ action: "login", key: "fixture-key" })).toMatchObject({ ok: true, token: "fixture-token", expires: "2027-01-01" });
  expect(mocks.fetch.mock.calls[0]?.[0]).toBe(`${host}/${paths.login}`);
  expect(requestBody(0)).toEqual({ mac_address: mac, device_key: "fixture-key" });
  expect(mocks.fetch.mock.calls[1]?.[1].headers['X-Token-Alias']).toBe("fixture-token");
});
it("reads playlist identifiers and protection flags", async () => {
  mocks.fetch.mockResolvedValue(response(fixture()));
  expect(await invoke({ action: "list", token: "fixture-token" })).toMatchObject({ ok: true, playlists: [{ id: "p1", name: "Sala", url: "https://example.com/list", protected: true }] });
  expect(requestBody(0)).toEqual({});
});
it("adds once using the provider-resolved app_device_id and exact general fields", async () => {
  mocks.fetch.mockResolvedValueOnce(response(fixture())).mockResolvedValueOnce(response({ success: true }));
  expect(await invoke({ action: "save", token: "fixture-token", playlist: { name: "João", url: "https://example.com/list?a=1&b=2", pin: "4567" } })).toEqual({ ok: true });
  expect(requestBody(1)).toEqual({ device_id: "device-from-provider", playlist_id: -1, playlist_name: "João", playlist_url: "https://example.com/list?a=1&b=2", protect: 1, pin: "4567", playlist_type: "general", user_name: "", password: "" });
  expect(mocks.fetch.mock.calls[1]?.[0]).toBe(`${host}/${paths.save}`);
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});
it("checks the existing PIN before editing the same ID", async () => {
  mocks.fetch.mockResolvedValueOnce(response(fixture())).mockResolvedValueOnce(response({ success: true }));
  expect(await invoke({ action: "save", token: "fixture-token", pin: "1234", playlist: { id: "p1", name: "Nova", url: "https://example.com/new" } })).toEqual({ ok: true });
  expect(requestBody(1)['playlist_id']).toBe("p1");
});
it("rejects incorrect PIN edits without sending a write", async () => {
  mocks.fetch.mockResolvedValue(response(fixture()));
  expect(await invoke({ action: "save", token: "fixture-token", pin: "0000", playlist: { id: "p1", name: "Nova", url: "https://example.com/new" } })).toEqual({ ok: false, error: "PIN inválido." });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});
it("deletes only the selected provider-confirmed playlist once", async () => {
  mocks.fetch.mockResolvedValueOnce(response(fixture())).mockResolvedValueOnce(response({ success: true }));
  expect(await invoke({ action: "delete", token: "fixture-token", playlistId: "p1" })).toEqual({ ok: true });
  expect(mocks.fetch.mock.calls[1]?.[0]).toBe(`${host}/${paths.delete}`);
  expect(requestBody(1)).toEqual({ device_id: "device-from-provider", playlist_id: "p1" });
});
it.each(["wrong-mac", "wrong-playlist"])("rejects %s without a write", async reason => {
  mocks.fetch.mockResolvedValue(response(fixture(reason === "wrong-mac" ? "11:22:33:44:55:66" : mac)));
  expect(await invoke({ action: "delete", token: "fixture-token", playlistId: reason === "wrong-playlist" ? "foreign" : "p1" })).toMatchObject({ ok: false });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});
it.each([302, 500])("never follows redirects or repeats uncertain writes (%s)", async status => {
  mocks.fetch.mockResolvedValueOnce(response(fixture())).mockResolvedValueOnce(new Response("", { status, headers: { Location: "https://example.com" } }));
  expect(await invoke({ action: "delete", token: "fixture-token", playlistId: "p1" })).toMatchObject({ ok: false });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
  expect(mocks.fetch.mock.calls.every(([, init]) => init.redirect === "manual")).toBe(true);
});
it("requires feature admission before contacting the provider", async () => {
  mocks.access.mockRejectedValue(new Error("Denied"));
  await expect(invoke({ action: "login", key: "fixture-key" })).rejects.toThrow("Denied");
  expect(mocks.fetch).not.toHaveBeenCalled();
});
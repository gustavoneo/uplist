import { afterEach, beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fetch: vi.fn(), access: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn };
  return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { enabledApps } from "./app-catalog";
import { getDriver, isUploadOnlyApp, needsCaptcha, needsDeviceKey } from "./portal-drivers";

const host = "https://flixnettv.com";
const mac = "aa:bb:cc:dd:ee:ff";
const token = "express:sess=sample; express:sess.sig=signature";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({
  data: { appId: "flixnet-player", mac, ...data }, context: { supabase: {} },
});
const html = '<table id="playlist-table"><tbody><tr><td>Sala</td><td>https://example.com/list?a=1&amp;b=2</td><td><button data-current_id="p1" data-protected="0"></button></td></tr></tbody></table><span id="expire-date">2027-01-01</span>';
const json = (body: unknown) => new Response(JSON.stringify(body));
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());

it("enables one FLIXNET identity with full management, MAC and Device Key on its fixed host", () => {
  expect(enabledApps().filter(a => a.id === "flixnet-player")).toHaveLength(1);
  expect(getDriver("flixnet-player")).toMatchObject({ host, family: "abe", confirmPlaylistSession: true });
  expect(isUploadOnlyApp("flixnet-player")).toBe(false);
  expect(needsDeviceKey("flixnet-player")).toBe(true);
  expect(needsCaptcha("flixnet-player")).toBe(false);
});
it("confirms MAC/key login through mylist using only returned cookies", async () => {
  const headers = new Headers({ Location: "/mylist" });
  headers.append("Set-Cookie", "express:sess=sample; HttpOnly");
  headers.append("Set-Cookie", "express:sess.sig=signature; HttpOnly");
  m.fetch.mockResolvedValueOnce(new Response("", { status: 302, headers })).mockResolvedValueOnce(new Response(html));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token, expires: "2027-01-01" });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/login`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ mac_address: mac, device_key: "sample-key" });
  expect(m.fetch.mock.calls[1]?.[1].headers.Cookie).toBe(token);
  expect(m.fetch.mock.calls.every(([, init]) => init.redirect === "manual")).toBe(true);
});
it("rejects login without a confirmed playlist page", async () => {
  m.fetch.mockResolvedValueOnce(new Response("", { status: 302, headers: { Location: "/mylist", "Set-Cookie": "express:sess=sample" } }))
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { Location: "/login" } }));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: false });
});
it("reads playlist IDs, names and decoded URLs", async () => {
  m.fetch.mockResolvedValue(new Response(html));
  expect(await call({ action: "list", token })).toMatchObject({ ok: true, playlists: [{ id: "p1", name: "Sala", url: "https://example.com/list?a=1&b=2", protected: false }] });
});
it("sends exactly the supplied create form without CAP-specific fields", async () => {
  m.fetch.mockResolvedValue(json({ status: "success" }));
  expect(await call({ action: "save", token, playlist: { name: "Sala", url: "https://example.com/list" } })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/savePlaylist`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ current_playlist_url_id: "-1", playlist_name: "Sala", playlist_url: "https://example.com/list", protect: "0", pin: "" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("edits only the explicit playlist ID with optional protection", async () => {
  m.fetch.mockResolvedValue(json({ status: "success" }));
  expect(await call({ action: "save", token, playlist: { id: "p1", name: "Quarto", url: "https://example.com/new", pin: "1234" } })).toEqual({ ok: true });
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ current_playlist_url_id: "p1", playlist_name: "Quarto", playlist_url: "https://example.com/new", protect: "1", pin: "1234" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("deletes only the selected playlist through the documented DELETE form", async () => {
  m.fetch.mockResolvedValue(json({ status: "success" }));
  expect(await call({ action: "delete", token, playlistId: "p1" })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/deletePlayListUrl`);
  expect(m.fetch.mock.calls[0]?.[1].method).toBe("DELETE");
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ playlist_url_id: "p1" });
});
it("blocks deletion without an explicit ID and operations without a session", async () => {
  expect(await call({ action: "delete", token })).toMatchObject({ ok: false });
  expect(await call({ action: "list" })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("does not replay uncertain writes or follow provider redirects", async () => {
  m.fetch.mockResolvedValue(new Response("", { status: 302, headers: { Location: "https://example.com" } }));
  expect(await call({ action: "save", token, playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(m.fetch.mock.calls[0]?.[1].redirect).toBe("manual");
});
it("enforces feature admission before accessing the official portal", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
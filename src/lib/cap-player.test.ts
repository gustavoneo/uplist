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
const host = "https://capplayer.com";
const mac = "aa:bb:cc:dd:ee:ff";
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId: "cap-player", mac, ...data }, context: { supabase: {} } });
const json = (body: unknown) => new Response(JSON.stringify(body));
const html = '<table id="playlist-table"><tbody><tr><td>Sala</td><td>https://example.com/list?a=1&amp;b=2</td><td><button data-current_id="p1" data-protected="0"></button></td></tr></tbody></table><span id="expire-date">2027-01-01</span>';
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
it("enables CAP PLAYER on a fixed host with MAC and Device Key, without captcha", () => {
  expect(enabledApps().filter(a => a.id === "cap-player")).toHaveLength(1);
  expect(getDriver("cap-player")).toMatchObject({ host, family: "abe", generalPlaylist: true });
  expect(needsDeviceKey("cap-player")).toBe(true);
  expect(needsCaptcha("cap-player")).toBe(false);
});
it("confirms cookie login by reading mylist with the newly returned cookies", async () => {
  const headers = new Headers({ Location: "/mylist" });
  headers.append("Set-Cookie", "express:sess=sample; HttpOnly");
  headers.append("Set-Cookie", "express:sess.sig=signature; HttpOnly");
  m.fetch.mockResolvedValueOnce(new Response("", { status: 302, headers })).mockResolvedValueOnce(new Response(html));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "express:sess=sample; express:sess.sig=signature", expires: "2027-01-01" });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/login`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ mac_address: mac, device_key: "sample-key" });
  expect(m.fetch.mock.calls[1]?.[1].headers.Cookie).toBe("express:sess=sample; express:sess.sig=signature");
  expect(m.fetch.mock.calls.every(([, init]) => init.redirect === "manual")).toBe(true);
});
it("rejects a redirect without session confirmation", async () => {
  m.fetch.mockResolvedValueOnce(new Response("", { status: 302, headers: { Location: "/mylist", "Set-Cookie": "express:sess=sample" } }))
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { Location: "/login" } }));
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: false });
});
it("reads named playlist IDs and decoded URLs from the portal table", async () => {
  m.fetch.mockResolvedValue(new Response(html));
  expect(await call({ action: "list", token: "express:sess=sample" })).toMatchObject({ ok: true, playlists: [{ id: "p1", name: "Sala", url: "https://example.com/list?a=1&b=2", protected: false }] });
});
it("sends the exact general-list form once to savePlaylist", async () => {
  m.fetch.mockResolvedValue(json({ status: "success" }));
  expect(await call({ action: "save", token: "express:sess=sample", playlist: { name: "Sala", url: "https://example.com/list", pin: "1234" } })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/savePlaylist`);
  expect(Object.fromEntries(new URLSearchParams(m.fetch.mock.calls[0]?.[1].body))).toEqual({ current_playlist_url_id: "-1", playlist_name: "Sala", playlist_url: "https://example.com/list", protect: "1", pin: "1234", playlist_type: "general", user_name: "", password: "" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("checks the old PIN before editing in place and before deletion", async () => {
  m.fetch.mockImplementation(async () => json({ status: "success" }));
  await call({ action: "save", token: "express:sess=sample", pin: "4321", playlist: { id: "p1", name: "Sala", url: "https://example.com/list" } });
  expect(m.fetch.mock.calls[0]?.[0]).toBe(`${host}/checkPlaylistPinCode/p1/4321`);
  expect(new URLSearchParams(m.fetch.mock.calls[1]?.[1].body).get("current_playlist_url_id")).toBe("p1");
  await call({ action: "delete", token: "express:sess=sample", playlistId: "p1", pin: "4321" });
  expect(m.fetch.mock.calls[2]?.[0]).toBe(`${host}/checkPlaylistPinCode/p1/4321`);
  expect(m.fetch.mock.calls[3]?.[0]).toBe(`${host}/deletePlayListUrl`);
  expect(m.fetch.mock.calls[3]?.[1].method).toBe("DELETE");
  expect(new URLSearchParams(m.fetch.mock.calls[3]?.[1].body).get("playlist_url_id")).toBe("p1");
});
it("blocks changes on an invalid PIN without attempting the write", async () => {
  m.fetch.mockResolvedValue(json({ status: "error", msg: "Invalid PIN" }));
  expect(await call({ action: "delete", token: "express:sess=sample", playlistId: "p1", pin: "4321" })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("never repeats failed writes or follows redirects to another host", async () => {
  m.fetch.mockResolvedValue(new Response("", { status: 302, headers: { Location: "https://example.com" } }));
  expect(await call({ action: "save", token: "express:sess=sample", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(m.fetch.mock.calls[0]?.[1].redirect).toBe("manual");
});
it("denies access before portal requests", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
import { afterEach, expect, it, vi } from "vitest";
import { automationPortal } from "./automation-portal";

afterEach(() => vi.unstubAllGlobals());
const host = "https://automation.uplist.site";
const base = { appId: "duplecast-iptv", mac: "AA:BB:CC:DD:EE:FF" } as const;
const ok = (body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

it("login keeps the Device Key without contacting the portal", async () => {
  const f = vi.fn(); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { ...base, action: "login", key: " 123456 " }, base.mac, "s");
  expect(r).toEqual({ ok: true, token: "auto:123456", cookie: "", expires: null });
  expect(f).not.toHaveBeenCalled();
});

it("save posts once to the fixed host with the secret and maps the app", async () => {
  const f = ok({ ok: true }); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { ...base, action: "save", token: "auto:123456", playlist: { name: "L", url: "http://x.com/a.m3u" } }, base.mac, "s");
  expect(r).toEqual({ ok: true });
  expect(f).toHaveBeenCalledTimes(1);
  const [url, init] = f.mock.calls[0] as [string, RequestInit];
  expect(url).toBe(`${host}/upload-playlist`);
  expect((init.headers as Record<string, string>)["X-Automation-Secret"]).toBe("s");
  expect(JSON.parse(init.body as string)).toMatchObject({ app: "duplecast", deviceId: base.mac, deviceKey: "123456" });
});

it("lists the device playlists through the service", async () => {
  const f = ok({ ok: true, playlists: [{ id: "5709171", name: "Sala", url: "http://x.com/a" }] }); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { ...base, action: "list", token: "auto:1" }, base.mac, "s");
  expect(r).toEqual({ ok: true, playlists: [{ id: "5709171", name: "Sala", url: "http://x.com/a", protected: false }], expires: null });
  expect(f.mock.calls[0]?.[0]).toBe(`${host}/list-playlists`);
});

it("deletes only the chosen playlist, once", async () => {
  const f = ok({ ok: true }); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { appId: "fun-play-pro", mac: base.mac, action: "delete", token: "auto:1", playlistId: "abc-1" }, base.mac, "s");
  expect(r).toEqual({ ok: true });
  expect(f).toHaveBeenCalledTimes(1);
  expect(f.mock.calls[0]?.[0]).toBe(`${host}/delete-playlist`);
  expect(JSON.parse((f.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({ app: "funplay", playlistId: "abc-1" });
});

it("does not retry a failed delete", async () => {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, error: "delete_failed:500" }), { status: 502 })); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { ...base, action: "delete", token: "auto:1", playlistId: "1" }, base.mac, "s");
  expect(r.ok).toBe(false);
  expect(f).toHaveBeenCalledTimes(1);
});

it("edits a Duplecast list in place, once, with its id and PIN", async () => {
  const f = ok({ ok: true }); vi.stubGlobal("fetch", f);
  const r = await automationPortal(host, { ...base, action: "save", token: "auto:1", playlist: { id: "5922996", name: "L", url: "http://x.com/get.php?username=a&password=b", pin: "1234" } }, base.mac, "s");
  expect(r).toEqual({ ok: true });
  expect(f).toHaveBeenCalledTimes(1);
  expect(JSON.parse((f.mock.calls[0]?.[1] as RequestInit).body as string)).toMatchObject({ app: "duplecast", playlistId: "5922996", pin: "1234" });
});

it("refuses FunPlay edits and calls without a session or secret", async () => {
  const f = vi.fn(); vi.stubGlobal("fetch", f);
  expect((await automationPortal(host, { appId: "fun-play-pro", mac: base.mac, action: "save", token: "auto:1", playlist: { id: "1", name: "L", url: "http://x.com" } }, base.mac, "s")).ok).toBe(false);
  expect((await automationPortal(host, { ...base, action: "list", token: "upload:1" }, base.mac, "s")).ok).toBe(false);
  expect((await automationPortal(host, { ...base, action: "save", token: "auto:1", playlist: { name: "L", url: "http://x.com" } }, base.mac, undefined)).ok).toBe(false);
  expect(f).not.toHaveBeenCalled();
});

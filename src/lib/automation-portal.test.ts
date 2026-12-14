import { afterEach, expect, it, vi } from "vitest";
import { automationPortal } from "./automation-portal";

afterEach(() => vi.unstubAllGlobals());
const base = { appId: "duplecast-iptv", mac: "AA:BB:CC:DD:EE:FF" } as const;

it("login keeps the Device Key without contacting the portal", async () => {
  const f = vi.fn(); vi.stubGlobal("fetch", f);
  const r = await automationPortal("https://automation.uplist.site", { ...base, action: "login", key: " 123456 " }, base.mac, "s");
  expect(r).toEqual({ ok: true, token: "upload:123456", cookie: "", expires: null });
  expect(f).not.toHaveBeenCalled();
});

it("save posts once to the fixed host with the secret and maps the app", async () => {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })); vi.stubGlobal("fetch", f);
  const r = await automationPortal("https://automation.uplist.site", { ...base, action: "save", token: "upload:123456", playlist: { name: "L", url: "http://x.com/a.m3u" } }, base.mac, "s");
  expect(r).toEqual({ ok: true });
  expect(f).toHaveBeenCalledTimes(1);
  const [url, init] = f.mock.calls[0] as [string, RequestInit];
  expect(url).toBe("https://automation.uplist.site/upload-playlist");
  expect((init.headers as Record<string, string>)["X-Automation-Secret"]).toBe("s");
  expect(JSON.parse(init.body as string)).toMatchObject({ app: "duplecast", deviceId: base.mac, deviceKey: "123456" });
});

it("refuses to send without the secret", async () => {
  const r = await automationPortal("https://automation.uplist.site", { ...base, action: "save", token: "upload:1", playlist: { name: "L", url: "http://x.com" } }, base.mac, undefined);
  expect(r.ok).toBe(false);
});

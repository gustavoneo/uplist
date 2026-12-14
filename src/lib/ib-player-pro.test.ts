import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ access: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: (args: unknown) => unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/feature-access", () => ({ assertAnyFeature: m.access }));
import { portalAction, type PortalInput } from "./portal.functions";
import { ibPlayerHeaders } from "./ib-player-pro";
import { enabledApps } from "./app-catalog";
import { getDriver, needsCaptcha, needsDeviceKey } from "./portal-drivers";
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.access.mockResolvedValue(undefined); });
afterEach(() => vi.unstubAllGlobals());
const respond = (body: unknown) => m.fetch.mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body))));

describe.each(["ib-player-pro", "ibo-pro-player"])("%s direct portal", (appId) => {
const call = (data: Partial<PortalInput>) => (portalAction as unknown as (args: unknown) => ReturnType<typeof portalAction>)({ data: { appId, mac: "AA:BB:CC:DD:EE:FF", ...data }, context: { supabase: {} } });

it("enables a separate key-based app without IBO captcha", () => {
  expect(enabledApps().filter(a => a.id === appId)).toHaveLength(1);
  expect(getDriver(appId)).toEqual({ family: "ib-pro", host: "https://api.iboproapp.com", macCase: "lower" });
  expect(needsCaptcha(appId)).toBe(false);
  expect(needsDeviceKey(appId)).toBe(true);
});
it("generates fresh timestamp checks rather than replaying captured headers", () => {
  const a = ibPlayerHeaders("aa:bb:cc:dd:ee:ff", "sample-key", 1794674123505);
  const b = ibPlayerHeaders("aa:bb:cc:dd:ee:ff", "sample-key", 1794674123506);
  expect(a["x-token-3"]).toBe("YWEiBo6aUJvYmI6Y2M6ZGQ6ZWVQck86ZPrOmY=");
  expect(a["x-hash"]).toBe("WVhIa0ZvN2RXTnZacEs6WTNQOF5HUjlcW1U3XW9eZlk0O35ZWDR5ZkdWd2M2VjZQVmc1T0dbN05FSHtRMUN8Vn5VeFFSdk9SQD8xNzk0Njc0MTIzNTA1");
  expect(atob(a["X-Gc-Token"]).endsWith("1794674123505")).toBe(true);
  expect(a["x-token"]).not.toBe(b["x-token"]);
  expect(a["x-hash"]).not.toBe(ibPlayerHeaders("aa:bb:cc:dd:ee:ff", "other-key", 1794674123505)["x-hash"]);
  expect(a["x-token-3"]).toBe(b["x-token-3"]);
});
it("connects with exact login fields on the fixed host and no redirects", async () => {
  respond({ status: true, token: "sample-session-token" });
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: true, token: "sample-session-token" });
  const [url, init] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.iboproapp.com/auth/login");
  expect(JSON.parse(init.body)).toEqual({ mac: "aa:bb:cc:dd:ee:ff", password: "sample-key" });
  expect(init.headers.Origin).toBe("https://iboproapp.com");
  expect(init.redirect).toBe("manual");
});
it("requires key and refuses login without returned session", async () => {
  expect(await call({ action: "login" })).toMatchObject({ ok: false });
  expect(m.fetch).not.toHaveBeenCalled();
  respond({ status: true });
  expect(await call({ action: "login", key: "sample-key" })).toMatchObject({ ok: false });
});
it("trims saved Device Keys before login and request checks", async () => {
  vi.spyOn(Date, "now").mockReturnValue(1794674123505);
  try {
    respond({ status: true, token: "sample-session-token" });
    expect(await call({ action: "login", key: "  sample-key  " })).toMatchObject({ ok: true });
    const init = m.fetch.mock.calls[0]?.[1];
    expect(JSON.parse(init.body).password).toBe("sample-key");
    expect(init.headers["x-hash"]).toBe(ibPlayerHeaders("aa:bb:cc:dd:ee:ff", "sample-key", 1794674123505)["x-hash"]);
    expect(m.fetch).toHaveBeenCalledTimes(1);
    m.fetch.mockClear();
    expect(await call({ action: "login", key: "   " })).toMatchObject({ ok: false });
    expect(m.fetch).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
  }
});
it("reads actual playlistw rows and refuses unknown response shapes", async () => {
  respond([{ id: "p1", name: "Sala", url: "https://example.com/list", is_protected: true }]);
  expect(await call({ action: "list", token: "sample-session-token" })).toMatchObject({ ok: true, playlists: [{ id: "p1", protected: true }] });
  expect(m.fetch.mock.calls[0]?.[0]).toBe("https://api.iboproapp.com/playlistw");
  expect(m.fetch.mock.calls[0]?.[1].method).toBe("GET");
  respond({ unexpected: [] });
  expect(await call({ action: "list", token: "sample-session-token" })).toMatchObject({ ok: false });
});
it("sends the documented creation payload once and retains explicit IDs for edits", async () => {
  respond({ status: true });
  expect(await call({ action: "save", token: "sample-session-token", playlist: { name: " Sala ", url: "https://example.com/list" } })).toEqual({ ok: true });
  const [url, init] = m.fetch.mock.calls[0] ?? [];
  expect(url).toBe("https://api.iboproapp.com/playlistw");
  expect(init.method).toBe("POST");
  expect(init.redirect).toBe("manual");
  expect(init.headers.Authorization).toBe("Bearer sample-session-token");
  expect(JSON.parse(init.body)).toEqual({ mac_address: "aa:bb:cc:dd:ee:ff", playlist_name: "Sala", playlist_url: "https://example.com/list", playlist_id: null, playlist_type: "URL", playlist_host: "", playlist_username: "", playlist_password: "", is_protected: false, type: "URL", pin: "" });
  expect(m.fetch).toHaveBeenCalledTimes(1);
  await call({ action: "save", token: "sample-session-token", playlist: { id: "p1", name: "Sala", url: "https://example.com/list", pin: "1234" } });
  expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body)).toMatchObject({ playlist_id: "p1", is_protected: true, pin: "1234" });
});
it("deletes only the supplied playlist ID", async () => {
  respond({ status: true });
  expect(await call({ action: "delete", token: "sample-session-token", playlistId: "p1" })).toEqual({ ok: true });
  expect(m.fetch.mock.calls[0]?.[1].method).toBe("DELETE");
  expect(JSON.parse(m.fetch.mock.calls[0]?.[1].body)).toEqual({ mac_address: "aa:bb:cc:dd:ee:ff", playlist_id: "p1" });
});
it("rejects errors and redirects without replaying writes", async () => {
  for (const status of [302, 403]) {
    m.fetch.mockClear().mockImplementation(() => Promise.resolve(new Response("Denied", { status })));
    expect(await call({ action: "save", token: "sample-session-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
    expect(m.fetch).toHaveBeenCalledTimes(1);
  }
  m.fetch.mockClear().mockRejectedValue(new Error("Connection closed"));
  expect(await call({ action: "save", token: "sample-session-token", playlist: { name: "Sala", url: "https://example.com/list" } })).toMatchObject({ ok: false });
  expect(m.fetch).toHaveBeenCalledTimes(1);
});
it("checks account permission before any portal call", async () => {
  m.access.mockRejectedValue(new Error("Denied"));
  await expect(call({ action: "login", key: "sample-key" })).rejects.toThrow("Denied");
  expect(m.fetch).not.toHaveBeenCalled();
});
});
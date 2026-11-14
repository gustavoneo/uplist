import { afterEach, expect, it, vi } from "vitest";
import { readProgestor, readProgestorAccount, importProgestorMigration, loginProgestor } from "./progestor.server";
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("reads the observed 12 customers and 9.52 credits from fixed authenticated dashboard reads", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ result: "success", iptv: { count: { all: 12, active: 12, trial: 0, new: 0 } } })))
    .mockResolvedValueOnce(new Response('<span class="rk-wallet" title="Seus créditos"><i class="fas fa-wallet"></i>9.52</span><span class="rk-user-txt"><b>test&amp;user</b><small>Revenda</small></span><input value="private-password">'));
  vi.stubGlobal("fetch", fetcher);
  expect(await readProgestorAccount("synthetic-session")).toEqual({ total: 12, balance: "9.52", username: "test&user" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["https://progestor.net/core/api.php?action=getDashStats", "https://progestor.net/dashboard"]);
  for (const [, init] of fetcher.mock.calls) expect(init).toMatchObject({ redirect: "manual", headers: { Cookie: "synthetic-session" } });
});
it.each(["0", "9,52"])("accepts actual zero or decimal-comma credits: %s", async (value) => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ result: "success", iptv: { count: { all: 12 } } })))
    .mockResolvedValueOnce(new Response(`<span class='extra rk-wallet'><i></i>${value}</span>`)));
  expect((await readProgestorAccount("synthetic")).balance).toBe(value.replace(",", "."));
});
it.each(["<form>Login</form>", '<span class="rk-wallet">unknown</span>'])("never substitutes zero for an unreadable wallet", async (html) => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ result: "success", iptv: { count: { all: 12 } } })))
    .mockResolvedValueOnce(new Response(html)));
  await expect(readProgestorAccount("synthetic")).rejects.toThrow("Não foi possível ler os créditos");
});
it("stops before the dashboard when saved-session stats are rejected", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response('{"result":"failed"}'));
  vi.stubGlobal("fetch", fetcher);
  await expect(readProgestorAccount("synthetic")).rejects.toThrow("Sessão não aceita ou expirada");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("keeps the supplied customer name without returning raw credentials", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "123", name: "Ana Souza", password: "private" }] }))));
  const result = await readProgestor("synthetic", 1, "Ana");
  expect(result.customers).toEqual([{ id: "1", username: "123", name: "Ana Souza", expires: "", screens: "", status: "", url: "http://hprodns.top:80/get.php?username=123&password=private&type=m3u_plus&output=ts" }]);
});
it("builds the confirmed ProStreaming popup link from returned credentials without another request", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 7, display_username: "test-user", password: "test-password" }] })));
  vi.stubGlobal("fetch", fetcher);
  expect((await readProgestor("synthetic", 1, "")).customers[0]?.url).toBe("http://hprodns.top:80/get.php?username=test-user&password=test-password&type=m3u_plus&output=ts");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("preserves an actual returned M3U instead of replacing its DNS or output", async () => {
  const url = "https://provided.example/get.php?username=test&password=returned&type=m3u_plus&output=mpegts";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "test", password: "other", m3u_url: url }] }))));
  expect((await readProgestor("synthetic", 1, "")).customers[0]?.url).toBe(url);
});
it.each([{ username: "test" }, { username: "test", password: null }, { username: "test", password: "" }, { password: "test" }])("does not fabricate a link when credentials are incomplete: %j", async (credentials) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, ...credentials }] }))));
  expect((await readProgestor("synthetic", 1, "")).customers[0]).not.toHaveProperty("url");
});
it("encodes credentials without losing query characters", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "test+user", password: "test&?# secret" }] }))));
  const customer = (await readProgestor("synthetic", 1, "")).customers[0];
  expect(customer?.url).toBeDefined();
  const url = new URL(customer?.url ?? "");
  expect(url.searchParams.get("username")).toBe("test+user");
  expect(url.searchParams.get("password")).toBe("test&?# secret");
  expect(url.searchParams.get("output")).toBe("ts");
});
it("returns an actual new M3U from import without repeating the paid write", async () => {
  const url = "https://destination.example/get.php?username=153828&password=new";
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, id: 114293, usuario: "153828", custo: 0.06, saldo: 9.64, msg: "Criado", m3u_url: url })));
  vi.stubGlobal("fetch", fetcher);
  expect((await importProgestorMigration("synthetic", "https://source.example/get.php?username=old")).url).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it.each([401, 403, 419, 429, 500])("records the login HTTP %s without exposing credentials or retrying", async (status) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetcher = vi.fn().mockResolvedValue(new Response("private provider body", { status }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginProgestor("private-user", "private-password")).rejects.toThrow();
  expect(log).toHaveBeenCalledExactlyOnceWith("ProGestor request failed", { stage: "login", category: "http", status });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it.each(["TimeoutError", "TypeError"])("records %s separately without logging the transport error or retrying", async (name) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetcher = vi.fn().mockRejectedValue(Object.assign(new Error("private transport details"), { name }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginProgestor("private-user", "private-password")).rejects.toThrow();
  expect(log).toHaveBeenCalledExactlyOnceWith("ProGestor request failed", { stage: "login", category: name === "TimeoutError" ? "timeout" : "transport" });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("identifies customer validation failures after accepted login without retrying login", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { headers: { "Set-Cookie": "PHPSESSID=synthetic12345; Path=/; HttpOnly" } }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginProgestor("private-user", "private-password")).rejects.toThrow();
  expect(log).toHaveBeenCalledExactlyOnceWith("ProGestor request failed", { stage: "customers", category: "http", status: 403 });
  expect(fetcher).toHaveBeenCalledTimes(2);
});it("uses a redirect mode accepted by the published server runtime", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false })));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginProgestor("private-user", "private-password")).rejects.toThrow("Login não confirmado");
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ redirect: "manual" });
});
it("refuses provider redirects without following or retrying them", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: "https://elsewhere.example/" } }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginProgestor("private-user", "private-password")).rejects.toThrow("redirecionou");
  expect(log).toHaveBeenCalledExactlyOnceWith("ProGestor request failed", { stage: "login", category: "redirect", status: 302 });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

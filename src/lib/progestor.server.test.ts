import { afterEach, expect, it, vi } from "vitest";
import { readProgestor, importProgestorMigration, loginProgestor } from "./progestor.server";
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("keeps the supplied customer name without returning raw credentials", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "123", name: "Ana Souza", password: "private" }] }))));
  const result = await readProgestor("synthetic", 1, "Ana");
  expect(result.customers).toEqual([{ id: "1", username: "123", name: "Ana Souza", expires: "", screens: "", status: "" }]);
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

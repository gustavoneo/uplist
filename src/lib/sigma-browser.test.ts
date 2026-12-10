import { afterEach, expect, it, vi } from "vitest";
import { connectSigmaWithToken, loginSigma, readSigma, sigmaMigration, sigmaServerChange, sigmaRenew, readSigmaMigratedPlaylist, SigmaSessionExpiredError, syncSigmaMigrationContact } from "./sigma-browser";
import { panelCanTrySigma } from "./panels";
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const json = (body: unknown) => new Response(JSON.stringify(body));
it("validates a pasted token directly against its named panel without relay or password login", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ id: "a", username: "test-master", credits: 12 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await connectSigmaWithToken("https://painelx3.digital", " 1|synthetic-session ")).toEqual({ token: "1|synthetic-session", username: "test-master", balance: "12" });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith("https://painelx3.digital/api/auth/me", expect.objectContaining({ method: "GET", headers: { Accept: "application/json", Authorization: "Bearer 1|synthetic-session" } }));
});
it("rejects an expired pasted token without retry", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(connectSigmaWithToken("https://painelx3.digital", "1|synthetic")).rejects.toBeInstanceOf(SigmaSessionExpiredError);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("does not accept a profile without a confirmed username", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ id: "a" })));
  await expect(connectSigmaWithToken("https://painelx3.digital", "1|synthetic")).rejects.toThrow("não confirmou o usuário");
});
it.each(["", "Bearer synthetic", "1|synthetic\nother", "x".repeat(16001)])("rejects malformed pasted token before any request", async (input) => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(connectSigmaWithToken("https://painelx3.digital", input)).rejects.toThrow("Cole apenas");
  expect(fetcher).not.toHaveBeenCalled();
});
it.each([
  ["SlimPlus", "https://painelslimplus.com"],
  ["Vellaris", "https://painelvellaris.top"],
  ["CineHUB", "https://painelcinehub.top"],
  ["X3", "https://painelx3.digital"],
])("renews through the selected %s Sigma connection, not a fixed X3 host", async (_name, origin) => {
  const customer = { id: "c1", username: "test-user", server_id: "s1", package_id: "trial", is_trial: "YES", expiry_date: "2026-11-23" };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(json({ data: customer }))
    .mockResolvedValueOnce(json({ data: [{ id: "s1", packages: [{ id: "trial", name: "Teste", is_trial: "YES" }, { id: "monthly", name: "Mensal", is_trial: "NO", connections: 1 }] }] }))
    .mockResolvedValueOnce(json({ credits_required: 1, duration_in_days: 30, connections: 1 }))
    .mockResolvedValueOnce(json({ data: { ...customer, package_id: "monthly", is_trial: "NO", expiry_date: "2026-12-23" } }));
  vi.stubGlobal("fetch", fetcher);
  const before = await sigmaRenew.customer(origin, "synthetic-connection-token", "c1");
  expect(before.isTrial).toBe(true);
  expect(await sigmaRenew.packages(origin, "synthetic-connection-token", before.serverId)).toEqual([{ id: "monthly", name: "Mensal", connections: 1 }]);
  const request = { customerId: before.id, package_id: "monthly", connections: 1 };
  expect(await sigmaRenew.quote(origin, "synthetic-connection-token", request)).toMatchObject({ credits: 1, days: 30 });
  expect(await sigmaRenew.renew(origin, "synthetic-connection-token", request)).toMatchObject({ id: "c1", isTrial: false, expiresAt: "2026-12-23" });
  expect(fetcher.mock.calls.map((args) => args[0])).toEqual([
    `${origin}/api/customers/c1`, `${origin}/api/servers`,
    `${origin}/api/customers/c1/calculate-renew-credits`, `${origin}/api/customers/c1/renew`,
  ]);
  expect(fetcher.mock.calls.every((args) => args[1].headers.Authorization === "Bearer synthetic-connection-token")).toBe(true);
  expect(fetcher.mock.calls.filter((args) => args[0].endsWith("/renew"))).toHaveLength(1);
});
it("updates matched Sigma contact once while preserving the full destination record", async () => {
  const raw = { id: "c1", username: "one", password: "unchanged", package_id: "p1", expiry_date: "2026-12-20", name: "", whatsapp: "" };
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [{ ...raw, server_id: "s1" }], last_page: 1 }))
    .mockResolvedValueOnce(json({ data: raw })).mockResolvedValueOnce(json({ success: true }))
    .mockResolvedValueOnce(json({ data: { ...raw, name: "Maria", whatsapp: "+258848123551" } }));
  vi.stubGlobal("fetch", fetcher);
  const authorize = vi.fn().mockResolvedValue("https://painelx3.digital");
  await syncSigmaMigrationContact("https://painelx3.digital", "synthetic", "one", "s1", { name: "Maria", whatsapp: "+258 84 812 3551" }, authorize);
  expect(JSON.parse(fetcher.mock.calls[2]?.[1].body)).toEqual({ ...raw, name: "Maria", whatsapp: "+258848123551" });
  expect(fetcher.mock.calls.map((args) => args[1].method)).toEqual(["GET", "GET", "PUT", "GET"]);
  expect(authorize).toHaveBeenCalledTimes(1);
});
it("does not update a duplicate username found on a later Sigma page", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [{ id: "c1", username: "one", server_id: "s1" }], last_page: 2 }))
    .mockResolvedValueOnce(json({ data: [{ id: "c2", username: "one", server_id: "s1" }], last_page: 2 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(syncSigmaMigrationContact("https://painelx3.digital", "synthetic", "one", "s1", { name: "Maria", whatsapp: "11999991111" }, async () => "https://painelx3.digital")).rejects.toThrow("segurança");
  expect(fetcher.mock.calls.every((args) => args[1].method === "GET")).toBe(true);
});
it("does not replay an uncertain contact write or any migration operation", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [{ id: "c1", username: "one" }], last_page: 1 }))
    .mockResolvedValueOnce(json({ id: "c1", username: "one" })).mockRejectedValueOnce(new Error("uncertain"));
  vi.stubGlobal("fetch", fetcher);
  await expect(syncSigmaMigrationContact("https://painelx3.digital", "synthetic", "one", "s1", { name: "Maria", whatsapp: "11999991111" }, async () => "https://painelx3.digital")).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(fetcher.mock.calls.filter((args) => args[1].method === "PUT")).toHaveLength(1);
});
it("reads returned Sigma servers with their embedded plans", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ data: [{ id: "s1", name: "Principal", packages: [{ id: "p1", name: "Premium" }] }] }));
  vi.stubGlobal("fetch", fetcher);
  expect(await sigmaMigration.servers("https://painelx3.digital", "synthetic")).toEqual([{ id: "s1", name: "Principal", packages: [{ id: "p1", name: "Premium" }] }]);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://painelx3.digital/api/servers");
});
it("uses the documented X3 plan query when the nested endpoint is absent", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response("missing", { status: 404 })).mockResolvedValueOnce(json({ data: [{ id: "p1", name: "Premium" }] }));
  vi.stubGlobal("fetch", fetcher);
  expect(await sigmaMigration.packages("https://painelx3.digital", "synthetic", "s1")).toEqual([{ id: "p1", name: "Premium" }]);
  expect(fetcher.mock.calls.map((args) => args[0])).toEqual(["https://painelx3.digital/api/servers/s1/packages", "https://painelx3.digital/api/packages?serverId=s1"]);
});
it("uses the final documented plan query only after empty read results", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [] })).mockResolvedValueOnce(json({ data: [] })).mockResolvedValueOnce(json({ data: [{ id: "p2", name: "P2P" }] }));
  vi.stubGlobal("fetch", fetcher);
  expect(await sigmaMigration.packages("https://painelplus.site", "synthetic", "s1")).toEqual([{ id: "p2", name: "P2P" }]);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("does not try alternative plan endpoints on session or protection refusals", async () => {
  for (const status of [401, 403, 419]) {
    const fetcher = vi.fn().mockResolvedValue(new Response("denied", { status }));
    vi.stubGlobal("fetch", fetcher);
    await expect(sigmaMigration.packages("https://painelx3.digital", "synthetic", "s1")).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  }
});
it("reports an unrecognized server response instead of a successful empty list", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ unexpected: true })));
  await expect(sigmaMigration.servers("https://painelplus.site", "synthetic")).rejects.toThrow("/api/servers");
});
it("allows only fixed Sigma origins, not arbitrary hosts or lookalikes", () => {
  for (const panel_url of ["https://painelplus.site", "https://painelvellaris.top", "https://painelx3.digital", "https://painelcinehub.top", "https://painelslimplus.com"])
    expect(panelCanTrySigma({ engine: "sigma", panel_url })).toBe(true);
  for (const panel_url of ["http://painelplus.site", "https://127.0.0.1", "https://localhost", "https://x.com/path"])
    expect(panelCanTrySigma({ engine: "sigma", panel_url })).toBe(false);
});
it("CineHUB logs in through the shared Sigma path and confirms the account", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "synthetic" })).mockResolvedValueOnce(json({ id: 1, username: "test", credits: 3 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await loginSigma("https://painelcinehub.top", "test", "synthetic-password")).toEqual({ token: "synthetic", balance: "3" });
  expect(fetcher.mock.calls.map((args) => args[0])).toEqual(["https://sigma.uplist.site/api/auth/login", "https://painelcinehub.top/api/auth/me"]);
  expect(fetcher.mock.calls[0]?.[1].headers["X-Target-Origin"]).toBe("https://painelcinehub.top");
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ username: "test", password: "synthetic-password", "cap-token": "" });
});
it("logs in once and confirms the profile before returning a tab-only session", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "synthetic-only" }))
    .mockResolvedValueOnce(json({ id: 42, username: "synthetic", credits: 2.87 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await loginSigma("https://painelplus.site", " synthetic ", " password ")).toEqual({ token: "synthetic-only", balance: "2.87" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ username: "synthetic", password: " password ", "cap-token": "" });
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ redirect: "error", credentials: "omit", mode: "cors" });
  expect(fetcher.mock.calls[1]?.[1].headers.Authorization).toBe("Bearer synthetic-only");
});
it("never marks a rejected login as connected or retries a challenge", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response("blocked", { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("verificação de segurança");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("distinguishes HTTP 422 validation from HTTP 403 access denial without retrying", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response("invalid", { status: 422 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelx3.digital", "test", "test")).rejects.toThrow("dados enviados na etapa de login (HTTP 422)");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("identifies a refused profile check rather than blaming the login request", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "synthetic" })).mockResolvedValueOnce(new Response("blocked", { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelx3.digital", "test", "test")).rejects.toThrow("confirmação da conta (HTTP 403)");
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("invalidates authenticated HTTP 419 sessions but not access-denied HTTP 403 sessions", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response("expired", { status: 419 })).mockResolvedValueOnce(new Response("blocked", { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(readSigma("https://painelx3.digital", "synthetic", 1, "")).rejects.toBeInstanceOf(SigmaSessionExpiredError);
  await expect(readSigma("https://painelx3.digital", "synthetic", 1, "")).rejects.not.toBeInstanceOf(SigmaSessionExpiredError);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("rejects malformed login and profile responses", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ success: true })).mockResolvedValueOnce(json({ token: "synthetic" })).mockResolvedValueOnce(json({}));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("Login não confirmado");
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("não confirmou a conta");
});
it("does not send passwords to unverified origins", async () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("http://other.example.com", "test", "test")).rejects.toThrow("não foi habilitado");
  expect(fetcher).not.toHaveBeenCalled();
});
it("reads 25-row owner-token pages without returning customer passwords", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ data: [{ id: 7, username: "test", password: "private", connections: 2, expiry_date: "2026-12-01", status: "active" }], total: 51, last_page: 3 }));
  vi.stubGlobal("fetch", fetcher);
  const result = await readSigma("https://painelvellaris.top", "synthetic-vellaris", 2, "test");
  expect(result).toEqual({ page: 2, total: 51, pages: 3, customers: [{ id: "7", username: "test", expires: "2026-12-01", screens: "2", status: "active" }] });
  const url = new URL(fetcher.mock.calls[0]?.[0]);
  expect(url.searchParams.get("perPage")).toBe("25");
  expect(url.searchParams.get("page")).toBe("2");
  expect(fetcher.mock.calls[0]?.[1].headers.Authorization).toBe("Bearer synthetic-vellaris");
});
it("reports cross-origin or network failure without a second login attempt", async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("ponte de login Sigma não respondeu");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("finds a supplied customer name on later pages without sending it as a username", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [{ id: 1, username: "111", name: "Outro" }], total: 26, last_page: 2 }))
    .mockResolvedValueOnce(json({ data: [{ id: 2, username: "222", full_name: "José Silva" }], total: 26, last_page: 2 }));
  vi.stubGlobal("fetch", fetcher);
  const result = await readSigma("https://painelx3.digital", "synthetic", 1, "Jose", "name");
  expect(result.customers).toEqual([{ id: "2", username: "222", name: "José Silva", expires: "", screens: "", status: "" }]);
  expect(result.total).toBe(1);
  expect(fetcher.mock.calls.map((args) => new URL(args[0]).searchParams.get("username"))).toEqual(["", ""]);
});
it("uses the selected Sigma origin and token for migration cost preview", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ data: { id: "batch-7", items: [{ id: "line-1", username: "old", credits: 0.71 }] } }));
  vi.stubGlobal("fetch", fetcher);
  const result = await sigmaMigration.create("https://painelvellaris.top", "synthetic-vellaris", "https://example.com/get.php?username=old&password=test");
  expect(result.batchId).toBe("batch-7");
  expect(result.items[0]?.credits).toBe("0.71");
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://painelvellaris.top/api/customermigrations");
  expect(fetcher.mock.calls[0]?.[1].headers.Authorization).toBe("Bearer synthetic-vellaris");
});
it("submits exactly the reviewed server, plan and selected IDs with no paid-write retry", async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError("uncertain delivery"));
  vi.stubGlobal("fetch", fetcher);
  await expect(sigmaMigration.approve("https://painelplus.site", "synthetic", { batchId: "batch-7", serverId: "server-2", packageId: "plan-3", ids: ["line-1"] })).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://painelplus.site/api/customermigrations/batch-7/approve");
  expect(fetcher.mock.calls[0]?.[1].method).toBe("PUT");
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ server_id: "server-2", package_id: "plan-3", ids: ["line-1"] });
});
it("rejects empty selections and path injection before sending a paid write", async () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  for (const input of [{ batchId: "../auth", serverId: "s", packageId: "p", ids: ["1"] }, { batchId: "b", serverId: "s", packageId: "p", ids: [] }])
    await expect(sigmaMigration.approve("https://painelplus.site", "synthetic", input)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
});
it("does not report a provider rejection as approval", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ success: false })));
  await expect(sigmaMigration.approve("https://painelx3.digital", "synthetic", { batchId: "b", serverId: "s", packageId: "p", ids: ["1"] })).rejects.toThrow("recusou");
});
it("moves the selected customer's server once without replaying failed delivery", async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error("uncertain")); vi.stubGlobal("fetch", fetcher);
  const customer = { id: "c1", serverId: "s1", username: "test", name: "", notes: "", server: "", expiry: "", status: "", owner: "" };
  const servers = [{ id: "s1", name: "A", packages: [] }, { id: "s2", name: "B", packages: [{ id: "p2", name: "IPTV" }] }];
  await expect(sigmaServerChange.move("https://painelvellaris.top", "synthetic", customer, "s2", "p2", servers)).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://painelvellaris.top/api/customers/c1/server-migration");
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ server_id: "s2", package_id: "p2" });
});
it("uses the new M3U supplied in the customer row even when server_id is absent", async () => {
  const url = "https://destination.example/get.php?username=123&password=new";
  const fetcher = vi.fn().mockResolvedValue(json({ data: [{ id: "c1", username: "123", m3u_url: url }] }));
  vi.stubGlobal("fetch", fetcher);
  expect(await readSigmaMigratedPlaylist("https://painelx3.digital", "synthetic", "123", "s1")).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(new URL(fetcher.mock.calls[0]?.[0]).searchParams.get("serverId")).toBe("");
});
it("waits for the migrated customer to appear with GET reads only", async () => {
  vi.useFakeTimers();
  const url = "https://destination.example/get.php?username=123&password=new";
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [] })).mockResolvedValueOnce(json({ data: [{ id: "c1", username: "123", server_id: "s1", m3u_url: url }] }));
  vi.stubGlobal("fetch", fetcher);
  const result = readSigmaMigratedPlaylist("https://painelx3.digital", "synthetic", "123", "s1");
  await vi.runAllTimersAsync();
  expect(await result).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls.every((args) => args[1].method === "GET")).toBe(true);
});
it("never assigns the first approval link to a different customer's TV", async () => {
  const fetcher = vi.fn().mockImplementation(async () => json({ data: [{ id: "c1", username: "123", server_id: "other", m3u_url: "https://destination.example/get.php?username=123" }] }));
  vi.stubGlobal("fetch", fetcher);
  vi.useFakeTimers();
  const result = readSigmaMigratedPlaylist("https://painelx3.digital", "synthetic", "123", "s1", { url: "https://destination.example/get.php?username=456" });
  await vi.runAllTimersAsync();
  expect(await result).toBeNull();
});
it("finds a renewal customer by scanning the list when the panel's username filter returns nothing, without renewing", async () => {
  const rows = [{ id: "a", username: "838179998" }, { id: "b", username: "742426956" }, { id: "c", username: "541817761" }];
  const fetcher = vi.fn()
    .mockResolvedValueOnce(json({ data: [], meta: { last_page: 1 } }))
    .mockResolvedValueOnce(json({ data: rows, meta: { last_page: 1 } }));
  vi.stubGlobal("fetch", fetcher);
  const found = await sigmaRenew.find("https://painelslimplus.com", "synthetic", " 742426956 ");
  expect(found.customers.map((c) => c.id)).toEqual(["b"]);
  expect(found.scanned).toBe(3);
  expect(fetcher.mock.calls.every((args) => (args[1].method ?? "GET") === "GET")).toBe(true);
});

it("falls back to a local scan when the username filter is empty in server change and the Painéis directory", async () => {
  const rows = [{ id: "a", username: "838179998" }, { id: "b", username: "742426956" }];
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(json({ data: [], meta: { last_page: 1 } }))
    .mockResolvedValueOnce(json({ data: rows, meta: { last_page: 1 } })));
  expect((await sigmaServerChange.customers("https://painelslimplus.com", "synthetic", 1, "742426956", "")).customers.map((c) => c.id)).toEqual(["b"]);
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(json({ data: [], meta: { total: 0, last_page: 1 } }))
    .mockResolvedValueOnce(json({ data: rows, meta: { total: 2, last_page: 1 } })));
  expect((await readSigma("https://painelslimplus.com", "synthetic", 1, "742426956")).customers.map((c) => c.id)).toEqual(["b"]);
});

it("renewal lookup also finds a customer by name", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(json({ data: [], meta: { last_page: 1 } }))
    .mockResolvedValueOnce(json({ data: [{ id: "a", username: "838179998", name: "Alexandre" }, { id: "b", username: "742426956", name: "Ana Lúcia" }], meta: { last_page: 1 } })));
  expect((await sigmaRenew.find("https://painelslimplus.com", "synthetic", "ana lucia")).customers.map((c) => c.id)).toEqual(["b"]);
});

it("Painéis and server-change searches also find a customer by name", async () => {
  const rows = [{ id: "a", username: "838179998", name: "Alexandre" }, { id: "b", username: "742426956", name: "Ana Lúcia" }];
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ data: [], meta: { last_page: 1 } })).mockResolvedValueOnce(json({ data: rows, meta: { last_page: 1 } })));
  expect((await sigmaServerChange.customers("https://painelslimplus.com", "synthetic", 1, "Ana Lucia", "")).customers.map((c) => c.id)).toEqual(["b"]);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ data: [], meta: { total: 0, last_page: 1 } })).mockResolvedValueOnce(json({ data: rows, meta: { total: 2, last_page: 1 } })));
  expect((await readSigma("https://painelslimplus.com", "synthetic", 1, "ana lúcia")).customers.map((c) => c.id)).toEqual(["b"]);
});

it("Sigma servers that ignore the search filter still find the customer on later pages (Vellaris/SlimPlus)", async () => {
  const page1 = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, username: `10${i}`, name: `Outro ${i}` }));
  const page2 = [{ id: "b", username: "742426956", name: "Ana Lúcia" }];
  const ignoring = () => vi.fn()
    .mockResolvedValueOnce(json({ data: page1, meta: { total: 4, last_page: 2 } }))
    .mockResolvedValueOnce(json({ data: page1, meta: { total: 4, last_page: 2 } }))
    .mockResolvedValueOnce(json({ data: page2, meta: { total: 4, last_page: 2 } }));
  vi.stubGlobal("fetch", ignoring());
  expect((await sigmaRenew.find("https://painelvellaris.top", "synthetic", "ana lucia")).customers.map((c) => c.id)).toEqual(["b"]);
  vi.stubGlobal("fetch", ignoring());
  expect((await sigmaServerChange.customers("https://painelvellaris.top", "synthetic", 1, "742426956", "")).customers.map((c) => c.id)).toEqual(["b"]);
  vi.stubGlobal("fetch", ignoring());
  expect((await readSigma("https://painelvellaris.top", "synthetic", 1, "Ana Lúcia")).customers.map((c) => c.id)).toEqual(["b"]);
});

it("keeps the panel's own results when it filters correctly, without scanning", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [{ id: "b", username: "742426956", name: "Ana" }], meta: { last_page: 1 } }));
  vi.stubGlobal("fetch", fetcher);
  expect((await sigmaRenew.find("https://painelx3.digital", "synthetic", "742426956")).customers.map((c) => c.id)).toEqual(["b"]);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects a relay session that belongs to another panel account", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "synthetic" })).mockResolvedValueOnce(json({ id: 1, username: "someone-else", credits: 3 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelx3.digital", "test", "test")).rejects.toThrow("sessão de outra conta");
});

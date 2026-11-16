import { afterEach, expect, it, vi } from "vitest";
import { areaAvailable, userFeatureInput } from "./admin";
import { PANEL_CATALOG, panelLoginInput, panelServerInput, panelCanConnect, panelCanTrySigma, panelConnectionUnavailable } from "./panels";
import { sealSession, openSession } from "./panel-session.server";
import { readProgestor, loginProgestor } from "./progestor.server";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("Painéis is open to every account by default and can be blocked globally or individually", () => {
  expect(areaAvailable("/paineis", [], true)).toBe(true);
  expect(areaAvailable("/paineis", [], false)).toBe(true);
  expect(areaAvailable("/paineis", [{ area: "paineis", enabled: false }], false)).toBe(false);
  expect(areaAvailable("/paineis", [{ area: "paineis", enabled: false }], false, [{ area: "paineis", enabled: true }])).toBe(true);
  expect(areaAvailable("/paineis", [], false, [{ area: "paineis", enabled: false }])).toBe(false);
});
it("Master can grant and revoke Painéis for selected users", () => {
  for (const enabled of [true, false, null])
    expect(
      userFeatureInput.parse({
        userId: "11111111-1111-4111-8111-111111111111",
        area: "paineis",
        enabled,
      }).enabled,
    ).toBe(enabled);
});
it("Sigma and Koffice are cataloged without accepting unsupported logins", () => {
  expect(PANEL_CATALOG.filter((p) => !p.available).map((p) => p.id)).toEqual(["sigma", "koffice"]);
  expect(() =>
    panelLoginInput.parse({ panelId: "sigma", username: "test", password: "test" }),
  ).toThrow();
});
it("encrypted sessions cannot be opened by another account", () => {
  vi.stubEnv("PANEL_CREDENTIAL_SECRET", "synthetic-test-only-key");
  const encrypted = sealSession("synthetic-session", "owner-a");
  expect(encrypted).not.toContain("synthetic-session");
  expect(openSession(encrypted, "owner-a")).toBe("synthetic-session");
  expect(() => openSession(encrypted, "owner-b")).toThrow();
});
it("server names and engines are independent and several Sigma servers can be configured", () => {
  const a = panelServerInput.parse({
    name: "SlimPlus",
    engine: "sigma",
    panelUrl: "https://painelplus.site/#/sign-in",
  });
  const b = panelServerInput.parse({
    name: "X3",
    engine: "sigma",
    panelUrl: "https://painelx3.digital",
  });
  expect(a.engine).toBe("sigma");
  expect(b.engine).toBe("sigma");
  expect(a.name).toBe("SlimPlus");
  expect(b.name).toBe("X3");
  expect(a.panelUrl).toBe("https://painelplus.site");
});
it("saved addresses never authorize an unverified endpoint", () => {
  expect(panelCanConnect({ engine: "progestor", panel_url: "https://progestor.net" })).toBe(true);
  expect(panelCanConnect({ engine: "progestor", panel_url: "https://other.example.com" })).toBe(
    false,
  );
  expect(panelCanConnect({ engine: "sigma", panel_url: "https://painelplus.site" })).toBe(false);
  for (const panelUrl of [
    "http://progestor.net",
    "https://127.0.0.1",
    "https://user:pass@progestor.net",
    "https://localhost",
    "https://host.internal",
  ])
    expect(panelServerInput.safeParse({ name: "test", engine: "sigma", panelUrl }).success).toBe(
      false,
    );
});
it("sessions are bound to individual server instances even within the same account", () => {
  vi.stubEnv("PANEL_CREDENTIAL_SECRET", "synthetic-test-only-key");
  const encrypted = sealSession(
    "synthetic-session",
    "owner-a",
    "server-one:progestor:https://progestor.net",
  );
  expect(openSession(encrypted, "owner-a", "server-one:progestor:https://progestor.net")).toBe(
    "synthetic-session",
  );
  expect(() =>
    openSession(encrypted, "owner-a", "server-two:progestor:https://progestor.net"),
  ).toThrow();
});
it("ProGestor uses native 25-row pages and returns no passwords or HTML action fields", async () => {
  const mock = vi
    .fn()
    .mockResolvedValue(
      new Response(
        JSON.stringify({
          recordsFiltered: 51,
          data: [
            {
              id: 1,
              display_username: "test-user",
              password: "synthetic-sensitive",
              action: "<button>edit</button>",
              exp_date: "2026-12-01",
              max_connections: 2,
              status: "active",
            },
          ],
        }),
      ),
    );
  vi.stubGlobal("fetch", mock);
  const result = await readProgestor("PHPSESSID=synthetic", 2, "test");
  expect(result.pages).toBe(3);
  const call = mock.mock.calls[0];
  if (!call) throw new Error("Expected ProGestor request");
  expect(new URL(call[0]).searchParams.get("start")).toBe("25");
  expect(new URL(call[0]).searchParams.get("length")).toBe("25");
  expect(result.customers[0]).toEqual({
    id: "1",
    username: "test-user",
    expires: "2026-12-01",
    screens: "2",
    status: "active",
    url: "http://hprodns.top:80/get.php?username=test-user&password=synthetic-sensitive&type=m3u_plus&output=ts",
  });
  expect(result.customers[0]).not.toHaveProperty("password");
  expect(result.customers[0]).not.toHaveProperty("action");
  expect(call[1].redirect).toBe("manual");
});
it("login is not successful merely because a cookie was returned", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      new Response("{}", { headers: { "set-cookie": "PHPSESSID=synthetic-session; HttpOnly" } }),
    )
    .mockResolvedValueOnce(new Response('{"ok":false}'));
  vi.stubGlobal("fetch", mock);
  await expect(loginProgestor("test", "test")).rejects.toThrow("Login não confirmado");
});

it("CineHUB uses the fixed experimental Sigma adapter without opening other hosts", () => {
  const server = { engine: "sigma", panel_url: "https://painelcinehub.top" };
  expect(panelServerInput.safeParse({ name: "CineHUB", engine: server.engine, panelUrl: server.panel_url }).success).toBe(true);
  expect(panelCanTrySigma(server)).toBe(true);
  expect(panelCanConnect(server)).toBe(false);
  expect(panelConnectionUnavailable(server)).toBeNull();
  expect(panelConnectionUnavailable({ engine: "sigma", panel_url: "https://qualquer-sigma.com" })).toBeNull();
  expect(panelConnectionUnavailable({ engine: "koffice", panel_url: "https://qualquer-sigma.com" })).not.toBeNull();
  expect(panelConnectionUnavailable({ engine: "sigma", panel_url: "https://painelx3.digital" })).toBeNull();
  expect(panelConnectionUnavailable({ engine: "progestor", panel_url: "https://progestor.net" })).toBeNull();
});

it("Warez connects only at its fixed address and builds the confirmed m3u8 link", async () => {
  expect(panelCanConnect({ engine: "warez", panel_url: "https://wmanage.link" })).toBe(true);
  expect(panelCanConnect({ engine: "warez", panel_url: "https://outro.example.com" })).toBe(false);
  const { warezCustomer } = await import("./warez.server");
  const c = warezCustomer({ id: "1", username: "j56382k", password: "a24p691", notes: "Ana", exp_date: "2026-11-20", max_connections: "2", status: "1" });
  expect(c.url).toBe("http://jdwd121.top/get.php?username=j56382k&password=a24p691&type=m3u_plus&output=m3u8");
  expect(c.name).toBe("Ana");
});

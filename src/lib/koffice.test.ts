import { afterEach, expect, it, vi } from "vitest";
import { kofficeCustomer, loginKoffice, readKoffice, readKofficeAccount } from "./koffice-browser";
import { panelCanConnect } from "./panels";

afterEach(() => vi.unstubAllGlobals());
const row = { id: "705997122", username: "test-user", password: "test-password", nota: "Gustavo", exp_date: "16/11/2026", max_connections: "1", status: "Teste" };

it("builds the confirmed UniPlay ts link and no guessed link for unknown panels", () => {
  expect(kofficeCustomer(row, "https://searchdefense.top").url).toBe("http://nanoignite.click/get.php?username=test-user&password=test-password&type=m3u_plus&output=ts");
  expect(kofficeCustomer(row, "https://outro-office.top").url).toBeUndefined();
});
it("Office panels connect on any public HTTPS address", () => {
  expect(panelCanConnect({ engine: "koffice", panel_url: "https://searchdefense.top" })).toBe(true);
  expect(panelCanConnect({ engine: "koffice", panel_url: "http://searchdefense.top" })).toBe(false);
});
it("logs in on the fixed API and lists customers with reg_password", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: "token-1234567890", crypt_pass: "crypt", username: "u" }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify([row]), { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  const session = await loginKoffice("https://searchdefense.top", "u", "p", "https://replacement.trycloudflare.com");
  expect(fetch.mock.calls[0]?.[0]).toBe("https://replacement.trycloudflare.com/api/login");
  const list = await readKoffice(session, 1, "");
  expect(fetch.mock.calls[1]?.[0]).toBe("https://gesapioffice.com/api/users-iptv?reg_password=crypt");
  expect(list.customers[0]?.name).toBe("Gustavo");
});

it("uses browser CORS without forbidden Origin/Referer headers or retries", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "token-1234567890", crypt_pass: "crypt", username: "u" })));
  vi.stubGlobal("fetch", fetch);
  await loginKoffice("https://searchdefense.top", "u", "p", "https://replacement.trycloudflare.com");
  expect(fetch).toHaveBeenCalledTimes(1);
  const init = fetch.mock.calls[0]?.[1];
  expect(init).toMatchObject({ mode: "cors", credentials: "omit", redirect: "error", method: "POST" });
  expect(new Headers(init?.headers).has("Origin")).toBe(false);
  expect(new Headers(init?.headers).has("Referer")).toBe(false);
});
it("reads Office credits and clients through the saved browser session without login", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ credits: "22.70", users_iptv: 42 })))
    .mockResolvedValueOnce(new Response(JSON.stringify([row])));
  vi.stubGlobal("fetch", fetch);
  expect(await readKofficeAccount(JSON.stringify({ token: "token-1234567890", crypt: "c+/=", origin: "https://searchdefense.top" }))).toEqual({ total: 1, balance: "22.70" });
  expect(fetch.mock.calls.map((call) => call[0])).toEqual(["https://gesapioffice.com/api/dash-reseller", "https://gesapioffice.com/api/users-iptv?reg_password=c%2B%2F%3D"]);
});
it("does not retry provider rejections or redirects", async () => {
  for (const status of [401, 404, 429, 302]) {
    const fetch = vi.fn().mockResolvedValue(new Response("", { status }));
    vi.stubGlobal("fetch", fetch);
    await expect(loginKoffice("https://searchdefense.top", "u", "p", "https://replacement.trycloudflare.com")).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});
it("recognizes Office credential rejection sent as HTTP 500 without retrying or leaking response values", async () => {
  for (const body of ["Credencias não encontradas", { message: "Credenciais não encontradas", token: "private-value" }]) {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    await expect(loginKoffice("https://searchdefense.top", "u", "p", "https://replacement.trycloudflare.com")).rejects.toThrow("Office recusou este login");
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});
it("reports the failing Office operation instead of treating a server failure as session expiry", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "private-error-value" }), { status: 500 }));
  vi.stubGlobal("fetch", fetch);
  await expect(readKofficeAccount(JSON.stringify({ token: "token-1234567890", crypt: "c", origin: "https://searchdefense.top" })))
    .rejects.toThrow("falha na consulta de saldo (HTTP 500)");
  expect(fetch).toHaveBeenCalledTimes(1);
});

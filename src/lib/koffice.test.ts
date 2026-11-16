import { afterEach, expect, it, vi } from "vitest";
import { kofficeCustomer, loginKoffice, readKoffice } from "./koffice.server";
import { panelCanConnect } from "./panels";

afterEach(() => vi.unstubAllGlobals());
const row = { id: "705997122", username: "726135550", password: "C304H3126X", nota: "Gustavo", exp_date: "16/11/2026", max_connections: "1", status: "Teste" };

it("builds the confirmed UniPlay ts link and no guessed link for unknown panels", () => {
  expect(kofficeCustomer(row, "https://searchdefense.top").url).toBe("http://nanoignite.click/get.php?username=726135550&password=C304H3126X&type=m3u_plus&output=ts");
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
  const session = await loginKoffice("https://searchdefense.top", "u", "p");
  expect(fetch.mock.calls[0]?.[0]).toBe("https://gesapioffice.com/api/login");
  const list = await readKoffice(session, 1, "");
  expect(fetch.mock.calls[1]?.[0]).toBe("https://gesapioffice.com/api/users-iptv?reg_password=crypt");
  expect(list.customers[0]?.name).toBe("Gustavo");
});

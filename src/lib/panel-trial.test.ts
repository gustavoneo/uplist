import { describe, expect, it } from "vitest";
import { htmlToText, parseKofficeTrial, parseWarezPackages, parseWarezTrial, warezTrialInput } from "./panel-trial";

describe("panel trials", () => {
  it("reads K-Office credentials, M3U and Smarters DNS", () => {
    const r = parseKofficeTrial({ username: 50565703, password: "k695p9463E", id: 7, test_hours: "1", exp_date: "2026-11-23T16:07:23Z",
      DNS_SMARTER: "http://uniplay.link", M3U8: "http://nanoignite.click/get.php?username=50565703", links_franchise: "<p>🌟 PIXEL PLAYER</p><p>Downloader - 5413559</p>" });
    expect(r.username).toBe("50565703");
    expect(r.dns).toBe("http://uniplay.link");
    expect(r.extra).toBe("🌟 PIXEL PLAYER\nDownloader - 5413559");
  });
  it("builds the Warez M3U from the returned credentials", () => {
    const r = parseWarezTrial({ username: "p42649s", password: "16k79t2", exp_date: "x" }, "http://jdwd121.top");
    expect(r.m3u).toBe("http://jdwd121.top/get.php?username=p42649s&password=16k79t2&type=m3u_plus&output=m3u8");
  });
  it("rejects missing credentials", () => { expect(() => parseWarezTrial({}, "http://h")).toThrow(); });
  it("accepts only Warez durations 1 to 4 hours", () => {
    const base = { connectionId: "00000000-0000-4000-8000-000000000000", packageId: "30" };
    expect(warezTrialInput.safeParse({ ...base, hours: 4 }).success).toBe(true);
    expect(warezTrialInput.safeParse({ ...base, hours: 6 }).success).toBe(false);
  });
  it("lists Warez packages", () => { expect(parseWarezPackages([{ id: 30, name: "1. Brasil" }])).toEqual([{ id: "30", name: "1. Brasil" }]); });
  it("decodes html entities", () => { expect(htmlToText("<p>a&amp;b</p>")).toBe("a&b"); });
});

describe("parseProgestorTrial", () => {
  it("reads credentials, M3U, expiry and Downloader from the message", async () => {
    const { parseProgestorTrial } = await import("./panel-trial");
    const r = parseProgestorTrial({ result: "success", message: "✅ *Usuário:* DYBVqhv8\r\n✅ *Senha:* du7N1cRY\r\n⚠️ 23/11/2026 19:34\r\nvia *DOWNLOADER* COD:\u00a05601158\r\nhttp://hprodns.top:80/get.php?username=DYBVqhv8&password=du7N1cRY&type=m3u_plus&output=ts" });
    expect(r.username).toBe("DYBVqhv8"); expect(r.password).toBe("du7N1cRY");
    expect(r.dns).toBe("http://hprodns.top"); expect(r.expiresAt).toBe("2026-11-23T19:34:00-03:00");
    expect(r.extra).toBe("Downloader: 5601158");
  });
  it("rejects a failed reply", async () => {
    const { parseProgestorTrial } = await import("./panel-trial");
    expect(() => parseProgestorTrial({ result: "error", message: "Sem créditos" })).toThrow("Sem créditos");
  });
});

describe("parseProgestorTrial without list", () => {
  it("builds the M3U from the fixed DNS when only credentials come back", async () => {
    const { parseProgestorTrial } = await import("./panel-trial");
    const r = parseProgestorTrial({ result: "success", data: { user: "abc123", pass: "xyz789" } });
    expect(r.m3u).toBe("http://hprodns.top/get.php?username=abc123&password=xyz789&type=m3u_plus&output=ts".replace("hprodns.top/", "hprodns.top:80/"));
    expect(r.dns).toBe("http://hprodns.top");
  });
});

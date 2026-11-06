import { describe, expect, it } from "vitest";
import { formatMac, isAllowedProxyHost, isBlockedHostname, parseM3uUrl } from "@/lib/iptv";

describe("iptv helpers", () => {
  it("formats MAC addresses", () => {
    expect(formatMac("001a79abcdef")).toBe("00:1A:79:AB:CD:EF");
  });
  it("extracts credentials from an M3U link", () => {
    expect(parseM3uUrl("http://servidor.com:8080/get.php?username=fulano&password=123&type=m3u")).toEqual({
      host: "http://servidor.com:8080", username: "fulano", password: "123",
    });
  });
  it("blocks internal addresses", () => {
    expect(isBlockedHostname("localhost")).toBe(true);
    expect(isBlockedHostname("192.168.0.10")).toBe(true);
    expect(isBlockedHostname("servidor.com")).toBe(false);
  });
  it("only proxies allowed player domains", () => {
    expect(isAllowedProxyHost("api.bobplayer.com")).toBe(true);
    expect(isAllowedProxyHost("evil.com")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { friendlyPortalError as fpe, externalPortal as ext, getDriver, isUploadSession, parseAbeList, parseAbeExpiry } from "./portal-drivers";
describe("portal error and external portals", () => {
  it("hides raw anti-bot strings", () => {
    expect(fpe("w5568177.1793980236.MdENdpCahgwvWWO0Le9uzXcu9YkJtS82")).toMatch(/bloqueou a conexão/);
  });
  it("keeps normal messages", () => {
    expect(fpe("Captcha is incorrect or expired")).toBe("Captcha is incorrect or expired");
  });
  it("IBOSOL opens the official web portal", () => {
    expect(ext("ibo-player-pro-ibosol")).toBe("https://iboproapp.com");
    expect(ext("ibo-player")).toBeUndefined();
  });
});

describe("upload-page session", () => {
  it("Brasil IPTV uses the upload page fallback", () => {
    expect(getDriver("brasil-iptv")?.uploadPage).toBe(true);
  });
  it("recognizes only upload-marked tokens", () => {
    expect(isUploadSession("upload:388426")).toBe(true);
    expect(isUploadSession("eyJhbGciOi")).toBe(false);
  });
});

describe("ABE Player list page", () => {
  it("reads lists and expiry from /mylist rows", () => {
    const html = `<div id="expire-date">2026-11-14</div><tbody><tr><td class="text-center">Sala</td><td class="text-center">http://a.com/x.m3u?a=1&amp;b=2</td><td><button data-current_id="abc123" data-protected="0"></button></td></tr><tr><td>Kids</td><td>This playlist is protected</td><td><button data-current_id="p9" data-protected="1"></button></td></tr></tbody>`;
    expect(parseAbeList(html)).toEqual([
      { id: "abc123", name: "Sala", url: "http://a.com/x.m3u?a=1&b=2", protected: false },
      { id: "p9", name: "Kids", url: "", protected: true },
    ]);
    expect(parseAbeExpiry(html)).toBe("2026-11-14");
  });
});

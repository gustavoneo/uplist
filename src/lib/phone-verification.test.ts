import { describe, expect, it } from "vitest";
import { maskVerificationPhone, phoneInput, phoneCodeLink } from "./phone-verification";

describe("WhatsApp phone rules", () => {
  it("masks the supplied mobile number automatically", () => {
    expect(maskVerificationPhone("11911113118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("(11) 91111-3118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("11911")).toBe("(11) 911");
    expect(maskVerificationPhone("")).toBe("");
  });
  it("accepts DDD plus eight digits even when the local number starts with 9", () => {
    expect(phoneInput.parse({ phone: "(62) 9958-9616" }).phone).toBe("6299589616");
    expect(maskVerificationPhone("6299589616")).toBe("(62) 9958-9616");
    expect(phoneInput.safeParse({ phone: "8592173306" }).success).toBe(true);
  });
  it("accepts DDD plus nine digits without requiring a particular first digit", () => {
    expect(phoneInput.parse({ phone: "(11) 91111-3118" }).phone).toBe("11911113118");
    expect(phoneInput.safeParse({ phone: "11811113118" }).success).toBe(true);
  });
  it("rejects fewer than ten or more than eleven numeric digits", () => {
    for (const phone of ["", "629958961", "119111131188", "+55 62 9958-9616"]) expect(phoneInput.safeParse({ phone }).success).toBe(false);
  });
  it("adapts the mask by length, including after removing the eleventh digit", () => {
    expect(maskVerificationPhone("62995896161")).toBe("(62) 99589-6161");
    expect(maskVerificationPhone("(62) 99589-616")).toBe("(62) 9958-9616");
    expect(maskVerificationPhone("1121113118")).toBe("(11) 2111-3118");
  });
  it("sends Central's full message with its own code, preserving its recipient", () => {
    const link = new URL(phoneCodeLink("https://wa.me/5511999999999?text=UPL-OLD", "UPL-48291"));
    expect(link.pathname).toBe("/5511999999999");
    expect(link.searchParams.get("text")).toBe("Meu código de cadastro no UpList: UPL-48291");
  });
  it("rejects a non-WhatsApp destination", () => {
    expect(() => phoneCodeLink("https://example.test/5511999999999", "UPL-48291")).toThrow();
  });
});
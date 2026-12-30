import { describe, expect, it } from "vitest";
import { maskVerificationPhone, phoneInput, phoneVerifyInput } from "./phone-verification";

describe("WhatsApp phone rules", () => {
  it("masks the supplied mobile number automatically", () => {
    expect(maskVerificationPhone("11911113118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("(11) 91111-3118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("11911")).toBe("(11) 911");
    expect(maskVerificationPhone("")).toBe("");
  });
  it("accepts DDD plus eight or nine digits", () => {
    expect(phoneInput.parse({ phone: "(62) 9958-9616" }).phone).toBe("6299589616");
    expect(phoneInput.parse({ phone: "(11) 91111-3118" }).phone).toBe("11911113118");
  });
  it("rejects fewer than ten or more than eleven numeric digits", () => {
    for (const phone of ["", "629958961", "119111131188", "+55 62 9958-9616"]) {
      expect(phoneInput.safeParse({ phone }).success).toBe(false);
    }
  });
  it("validates 6-digit OTP verification codes", () => {
    expect(phoneVerifyInput.parse({ code: "123 456" }).code).toBe("123456");
    expect(phoneVerifyInput.safeParse({ code: "12345" }).success).toBe(false);
  });
});
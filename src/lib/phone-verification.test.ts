import { describe, expect, it } from "vitest";
import { maskVerificationPhone, phoneInput } from "./phone-verification";

describe("WhatsApp phone rules", () => {
  it("masks the supplied mobile number automatically", () => {
    expect(maskVerificationPhone("11911113118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("(11) 91111-3118")).toBe("(11) 91111-3118");
    expect(maskVerificationPhone("11911")).toBe("(11) 911");
    expect(maskVerificationPhone("")).toBe("");
  });
  it("accepts only DDD plus nine mobile digits starting with 9", () => {
    expect(phoneInput.safeParse({ phone: "(11) 91111-3118" }).success).toBe(true);
    for (const phone of ["1191113118", "11811113118", "911113118", "119111131188"]) {
      expect(phoneInput.safeParse({ phone }).success).toBe(false);
    }
  });
  it("accepts only DDD plus eight landline digits starting with 2 through 5", () => {
    for (const first of [2, 3, 4, 5]) expect(phoneInput.safeParse({ phone: `11${first}1113118` }).success).toBe(true);
    for (const phone of ["1161113118", "1111113118", "112111311", "11211113118"]) expect(phoneInput.safeParse({ phone }).success).toBe(false);
    expect(maskVerificationPhone("1121113118")).toBe("(11) 2111-3118");
  });
});
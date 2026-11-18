import { describe, expect, it } from "vitest";
import { customerCountry } from "./customer-country";

describe("customer flags by DDI", () => {
  it("identifies Mozambique's +258", () => {
    expect(customerCountry("+258 84 812 3551")).toBe("MZ");
    expect(customerCountry("258848123551")).toBe("MZ");
  });
  it("keeps Brazilian local numbers and national DDD 55 Brazilian", () => {
    expect(customerCountry("(21)97145-6328")).toBe("BR");
    expect(customerCountry("(55)97145-6328")).toBe("BR");
    expect(customerCountry("+55 21 97145-6328")).toBe("BR");
  });
  it("identifies other international calling codes", () => {
    expect(customerCountry("+351 912 345 678")).toBe("PT");
    expect(customerCountry("+244 923 456 789")).toBe("AO");
    expect(customerCountry("+44 7911 123456")).toBe("GG");
  });
  it("distinguishes countries sharing +1 by their area codes", () => {
    expect(customerCountry("+1 202 555 0123")).toBe("US");
    expect(customerCountry("+1 416 555 0123")).toBe("CA");
  });
  it("does not invent a country for absent, unknown or ambiguous phones", () => {
    for (const phone of [undefined, "", "hello", "+999123456789", "+1", "21"]) expect(customerCountry(phone)).toBeUndefined();
  });
});
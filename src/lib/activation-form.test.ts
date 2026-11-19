import { describe, expect, it } from "vitest";
import { activationFormSchema } from "./activation-form";

const base = { mac: "A1:B2:C3:D4:E5:F6", deviceKey: "", name: "", phone: "" };
describe("activation preparation inputs", () => {
  it("accepts optional Device Key without requiring customer details", () => {
    expect(activationFormSchema.parse(base).deviceKey).toBe("");
    expect(activationFormSchema.parse({ ...base, deviceKey: "123456" }).deviceKey).toBe("123456");
  });
  it("requires a complete MAC and accepts app alphanumeric identifiers", () => {
    expect(activationFormSchema.safeParse({ ...base, mac: "" }).success).toBe(false);
    expect(activationFormSchema.safeParse({ ...base, mac: "HZ:A7:R2:6H:9K:0M" }).success).toBe(true);
  });
  it("normalizes Brazilian phone and preserves foreign DDI", () => {
    expect(activationFormSchema.parse({ ...base, phone: "+55 11 99999-8888" }).phone.replace(/\s/g, "")).toBe("(11)99999-8888");
    expect(activationFormSchema.parse({ ...base, phone: "+258 84 812 3551" }).phone.replace(/\s/g, "")).toBe("+258848123551");
    expect(activationFormSchema.safeParse({ ...base, phone: "123" }).success).toBe(false);
  });
});
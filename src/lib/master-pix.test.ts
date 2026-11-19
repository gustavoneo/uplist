import { expect, it } from "vitest";
import { masterPixSettingsInput, parsePriceCents, whatsappLink } from "./master-pix";
it("parses Master prices in reais", () => {
  expect(parsePriceCents("25,00")).toBe(2500);
  expect(parsePriceCents("1.250,50")).toBe(125050);
  expect(parsePriceCents("")).toBeNull();
});
it("rejects test tokens and prices below R$ 1", () => {
  const base = { enabled: true, priceStart: 2500, pricePro: null, priceMaster: null };
  expect(masterPixSettingsInput.safeParse({ ...base, token: "TEST-123" }).success).toBe(false);
  expect(masterPixSettingsInput.safeParse({ ...base, priceStart: 50 }).success).toBe(false);
});
it("builds a WhatsApp link to the Master with Brazil code", () => {
  expect(whatsappLink("11999998888", "oi")).toBe("https://wa.me/5511999998888?text=oi");
  expect(whatsappLink(null, "oi")).toBeNull();
});

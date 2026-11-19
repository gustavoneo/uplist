import { expect, it } from "vitest";
import { masterPixSettingsInput, masterWhatsappInput, parsePriceCents, whatsappLink } from "./master-pix";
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
it("accepts a complete Master WhatsApp independently of Pix credentials", () => {
  expect(masterWhatsappInput.parse({ phone: "+55 11 99999-8888" })).toEqual({ phone: "(11)99999-8888" });
  expect(masterWhatsappInput.safeParse({ phone: "11999" }).success).toBe(false);
});
it("preserves international WhatsApp country codes and encodes the message", () => {
  expect(whatsappLink("+1 202 555 0123", "Olá & Pix")).toBe("https://wa.me/12025550123?text=Ol%C3%A1%20%26%20Pix");
  expect(whatsappLink("+258 84 812 3551", "oi")).toBe("https://wa.me/258848123551?text=oi");
  expect(whatsappLink("javascript:11999998888", "oi")).toBeNull();
});

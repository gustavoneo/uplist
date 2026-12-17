import { expect, it } from "vitest";
import { safeSupplierPaymentUrl, supplierActivationPayload, supplierActivationConfirmed, supplierPaymentUrl, supplierPixSchema } from "./gerencia-clientes";
it("sends only MAC and optional customer contact, never Device Key", () => {
  expect(supplierActivationPayload("9xtream-4k-player", { mac: "70:2A:D5:14:5E:D6", deviceKey: "not-sent", name: "Gustavo", phone: "(21)97145-6328" })).toEqual({ appSlug: "9xtream-4k-player", mac: "70:2A:D5:14:5E:D6", clientName: "Gustavo", clientPhone: "21971456328" });
});
it("requires paid and activated supplier states, not merely a successful HTTP response", () => {
  expect(supplierActivationConfirmed({ paymentStatus: "PAID", activationStatus: "PAID_WAITING" })).toBe(false);
  expect(supplierActivationConfirmed({ paymentStatus: "PENDING", activationStatus: "ACTIVATED" })).toBe(false);
  expect(supplierActivationConfirmed({ paymentStatus: "PAID", activationStatus: "ACTIVATED" })).toBe(true);
});
it("rejects empty or unidentified creation responses", () => {
  expect(supplierPixSchema.safeParse({}).success).toBe(false);
  expect(supplierPixSchema.safeParse({ activationId: "", amount: 11 }).success).toBe(false);
});
test("reads the InfinitePay link wherever the supplier places it", () => {
  const link = "https://checkout.infinitepay.io/gabriel-ludgero/MhG7awML2x";
  expect(supplierPaymentUrl({ activationId: "a", amount: 11.5, pixCode: "", checkoutUrl: link })).toBe(link);
  expect(supplierPaymentUrl({ activationId: "a", payment: { link } })).toBe(link);
  expect(supplierPaymentUrl({ activationId: "a", amount: 11.5, pixCode: "" })).toBeNull();
});
test("refuses payment links outside InfinitePay", () => {
  for (const bad of ["http://checkout.infinitepay.io/x", "https://infinitepay.io.evil.com/x", "https://user:pw@checkout.infinitepay.io/x", "https://evil.com/?u=checkout.infinitepay.io", "javascript:alert(1)", 5, null]) expect(safeSupplierPaymentUrl(bad)).toBeNull();
});
test("accepts an order answered without a Pix code", () => {
  expect(supplierPixSchema.safeParse({ activationId: "a", amount: 11.5, pixCode: null, pixQrCode: null, expiresAt: null }).success).toBe(true);
});

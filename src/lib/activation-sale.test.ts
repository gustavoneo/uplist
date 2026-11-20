import { expect, it } from "vitest";
import { requirePaidSale, salePaymentMatches } from "./activation-sale";
import type { MpPayment } from "./mercado-pago";
const order = { id: "sale", owner_id: "owner", request_id: "request", amount_cents: 1600, external_id: "123" };
const payment: MpPayment = { id: "123", status: "approved", currency_id: "BRL", payment_method_id: "pix", transaction_amount: 16, external_reference: "sale", metadata: { master_id: "owner", request_id: "request" } };
it("accepts only the Owner sale price, not the supplier cost", () => {
  expect(salePaymentMatches(payment, order)).toBe(true);
  expect(salePaymentMatches({ ...payment, transaction_amount: 11 }, order)).toBe(false);
});
it("rejects another recipient or sale identity", () => {
  expect(salePaymentMatches({ ...payment, metadata: { ...payment.metadata, master_id: "supplier" } }, order)).toBe(false);
  expect(salePaymentMatches({ ...payment, external_reference: "other-sale" }, order)).toBe(false);
});
it("requires confirmed customer payment before supplier submission", () => {
  expect(() => requirePaidSale({ status: "pending" })).toThrow();
  expect(() => requirePaidSale({ status: "cancelled" })).toThrow();
  expect(() => requirePaidSale({ status: "paid" })).not.toThrow();
});
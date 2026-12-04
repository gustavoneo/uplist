import { expect, it } from "vitest";
import { mpPaymentSchema, paymentMatches, verifyMpSignature } from "./mercado-pago";
const order = { id: "00000000-0000-4000-8000-000000000001", master_id: "00000000-0000-4000-8000-000000000002", request_id: "00000000-0000-4000-8000-000000000003", amount_cents: 7500, external_id: null };
const payment = mpPaymentSchema.parse({ id: 123, status: "approved", currency_id: "BRL", payment_method_id: "pix", transaction_amount: 75, external_reference: order.id, metadata: { master_id: order.master_id, request_id: order.request_id } });
it("matches only the exact order amount and commercial identity", () => {
  expect(paymentMatches(payment, order)).toBe(true);
  expect(paymentMatches({ ...payment, transaction_amount: 74.99 }, order)).toBe(false);
  expect(paymentMatches(payment, { ...order, request_id: crypto.randomUUID() })).toBe(false);
  expect(paymentMatches(payment, { ...order, master_id: crypto.randomUUID() })).toBe(false);
  expect(paymentMatches(payment, { ...order, external_id: "456" })).toBe(false);
});
it.each([{ currency_id: "USD" }, { payment_method_id: "visa" }, { payment_method_id: "master" }, { payment_method_id: "bolbradesco" }, { payment_method_id: "account_money" }])("rejects non-BRL or non-Pix responses %j", (change) => {
  expect(mpPaymentSchema.safeParse({ ...payment, ...change }).success).toBe(false);
});
it("verifies signed notifications and rejects tampering, stale events and unsigned calls", async () => {
  const now = 1795093200000, ts = String(now / 1000);
  // Public fixture only, never a production credential.
  const fixture = "public-unit-test-signature-key";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(fixture), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`id:123;request-id:fixture;ts:${ts};`));
  const hash = Array.from(new Uint8Array(signature), (n) => n.toString(16).padStart(2, "0")).join("");
  const headers = { "x-request-id": "fixture", "x-signature": `ts=${ts},v1=${hash}` };
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=123", { headers }), fixture, now)).toBe(true);
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=456", { headers }), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=123", { headers }), fixture, now + 660000)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=123"), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?id=123&topic=payment", { headers }), fixture, now)).toBe(true);
  expect(await verifyMpSignature(new Request("https://example.test/?id=123&topic=payment"), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?id=456&topic=payment", { headers }), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=123&id=456&topic=payment", { headers }), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?data.id=123&data.id=456", { headers }), fixture, now)).toBe(false);
  expect(await verifyMpSignature(new Request("https://example.test/?id=123&topic=merchant_order", { headers }), fixture, now)).toBe(false);
});
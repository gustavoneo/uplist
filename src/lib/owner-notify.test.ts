import { expect, test } from "vitest";
import { buildSaleNotification } from "./owner-notify.server";
const sale = { app_name: "IBO", mac: "AA", customer_name: "Ana", amount_cents: 1600 };
test("includes supplier Pix code and cost when available", () => {
  const { body } = buildSaleNotification(sale, { amount: 11, pix_code: "PIXCODE123" });
  expect(body).toContain("PIXCODE123");
  expect(body).toContain("Custo fornecedor: R$ 11,00");
});
test("falls back to app instruction without supplier Pix", () => {
  expect(buildSaleNotification(sale, null).body).toContain("Pague o fornecedor no UpLIST.");
});

test("sends the supplier payment link when there is no Pix code", () => {
  const { body } = buildSaleNotification(sale, { amount: 11.5, pix_code: null, payment_url: "https://checkout.infinitepay.io/loja/abc" });
  expect(body).toContain("https://checkout.infinitepay.io/loja/abc");
  expect(body).toContain("Custo fornecedor: R$ 11,50");
});

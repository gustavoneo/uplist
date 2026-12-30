import { expect, test } from "vitest";
import { buildSaleNotification, buildSupplierActions, buildSupplierPendingNotification } from "./owner-notify.server";
const sale = { app_name: "IBO", mac: "AA:BB:CC:DD:EE:FF", customer_name: "Ana", customer_phone: "(11) 99999-0000", amount_cents: 1600 };

test("includes supplier Pix code and cost when available", () => {
  const { body } = buildSaleNotification(sale, { amount: 11, pix_code: "PIXCODE123" });
  expect(body).toContain("PIXCODE123");
  expect(body).toContain("Custo fornecedor: R$ 11,00");
  expect(body).toContain("(11) 99999-0000");
});

test("falls back to app instruction without supplier Pix", () => {
  expect(buildSaleNotification(sale, null).body).toContain("Pague o fornecedor no UpLIST.");
});

test("sends the supplier payment link when there is no Pix code", () => {
  const { body } = buildSaleNotification(sale, { amount: 11.5, pix_code: null, payment_url: "https://checkout.infinitepay.io/loja/abc" });
  expect(body).toContain("https://checkout.infinitepay.io/loja/abc");
  expect(body).toContain("Custo fornecedor: R$ 11,50");
});

test("includes both Pagar fornecedor button and Copiar Pix button when supplier returns both", () => {
  const actions = buildSupplierActions({
    amount: 11.5,
    pix_code: "000201PIXCODE123",
    payment_url: "https://checkout.infinitepay.io/loja/abc",
  });
  expect(actions).toContain("view, Pagar fornecedor, https://checkout.infinitepay.io/loja/abc");
  expect(actions).toContain("copy, Copiar Pix fornecedor, 000201PIXCODE123");
  expect(actions).toContain("view, Abrir vendas, https://uplist.site/historico-vendas");
  const { body } = buildSaleNotification(sale, {
    amount: 11.5,
    pix_code: "000201PIXCODE123",
    payment_url: "https://checkout.infinitepay.io/loja/abc",
  });
  expect(body).toContain("https://checkout.infinitepay.io/loja/abc");
  expect(body).toContain("000201PIXCODE123");
});

test("rejects non-HTTPS or delimiter-bearing supplier links from action buttons", () => {
  expect(buildSupplierActions({ amount: 10, pix_code: null, payment_url: "http://checkout.infinitepay.io/loja/abc" })).not.toContain("Pagar fornecedor");
  expect(buildSupplierActions({ amount: 10, pix_code: null, payment_url: "https://checkout.infinitepay.io/a;b" })).not.toContain("Pagar fornecedor");
});

test("builds pending supplier notification with app, MAC, cost, customer, and link", () => {
  const { title, body } = buildSupplierPendingNotification(
    {
      app_name: "IBO PRO PLAYER",
      mac: "AA:BB:CC:DD:EE:FF",
      customer_name: "João",
      amount: 11.5,
      pix_code: null,
      payment_url: "https://checkout.infinitepay.io/loja/xyz",
    },
    { amount_cents: 1650 },
  );
  expect(title).toBe("Pagamento pendente ao fornecedor");
  expect(body).toContain("IBO PRO PLAYER");
  expect(body).toContain("AA:BB:CC:DD:EE:FF");
  expect(body).toContain("João");
  expect(body).toContain("Venda ao cliente: R$ 16,50");
  expect(body).toContain("Custo fornecedor: R$ 11,50");
  expect(body).toContain("https://checkout.infinitepay.io/loja/xyz");
});

import { describe, expect, it } from "vitest";
import {
  formatFastDePixSaleExternalId,
  getActivationSaleProviderOrder,
  isFastDePixSaleOrder,
  parseFastDePixSaleTxId,
  parseStorePaymentProviderPreference,
  resolveActivationSaleProvider,
  saleFastDePixMatches,
} from "./activation-sale";

describe("activation store dual-gateway helpers", () => {
  it("formats and parses fastdepix external_id prefix safely", () => {
    expect(formatFastDePixSaleExternalId("tx-123")).toBe("fastdepix:tx-123");
    expect(formatFastDePixSaleExternalId("fastdepix:tx-123")).toBe("fastdepix:tx-123");
    expect(parseFastDePixSaleTxId("fastdepix:tx-123")).toBe("tx-123");
    expect(parseFastDePixSaleTxId("123456789")).toBeNull();
    expect(parseFastDePixSaleTxId("fastdepix:")).toBeNull();
    expect(isFastDePixSaleOrder({ external_id: "fastdepix:abc" })).toBe(true);
    expect(isFastDePixSaleOrder({ external_id: "987654" })).toBe(false);
  });

  it("parses preference safely and defaults invalid/array values to auto", () => {
    expect(parseStorePaymentProviderPreference("fastdepix")).toBe("fastdepix");
    expect(parseStorePaymentProviderPreference({ provider: "mercadopago" })).toBe("mercadopago");
    expect(parseStorePaymentProviderPreference([{ slug: "bob-player" }])).toBe("auto");
    expect(parseStorePaymentProviderPreference(null)).toBe("auto");
  });

  it("orders primary and automatic contingency gateway correctly", () => {
    // Both configured, auto/fastdepix -> FastDePix first, Mercado Pago contingency
    expect(getActivationSaleProviderOrder({ fastdepix: "k", mercadopago: "t", preferred: "auto" })).toEqual([
      "fastdepix",
      "mercadopago",
    ]);
    expect(getActivationSaleProviderOrder({ fastdepix: "k", mercadopago: "t", preferred: "fastdepix" })).toEqual([
      "fastdepix",
      "mercadopago",
    ]);
    // Both configured, mercadopago -> Mercado Pago first, FastDePix contingency
    expect(getActivationSaleProviderOrder({ fastdepix: "k", mercadopago: "t", preferred: "mercadopago" })).toEqual([
      "mercadopago",
      "fastdepix",
    ]);
    // Only Mercado Pago configured
    expect(resolveActivationSaleProvider({ mercadopago: "t", preferred: "auto" })).toBe("mercadopago");
    // Only FastDePix configured
    expect(resolveActivationSaleProvider({ fastdepix: "k", preferred: "mercadopago" })).toBe("fastdepix");
    // None configured
    expect(getActivationSaleProviderOrder({})).toEqual([]);
  });

  it("matches FastDePix transaction strictly by exact amount and external_id", () => {
    const order = { amount_cents: 1650, external_id: null };
    expect(saleFastDePixMatches({ id: "fdp-1", amountCents: 1650 }, order)).toBe(true);
    expect(saleFastDePixMatches({ id: "fdp-1", amountCents: 1600 }, order)).toBe(false);
    expect(saleFastDePixMatches({ id: "fdp-2", amountCents: 1650 }, { amount_cents: 1650, external_id: "fastdepix:fdp-1" })).toBe(false);
    expect(saleFastDePixMatches({ id: "fdp-1", amountCents: 1650 }, { amount_cents: 1650, external_id: "fastdepix:fdp-1" })).toBe(true);
  });
});

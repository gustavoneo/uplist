import { expect, test } from "vitest";
import { creditPricingInput, creditPackageCents, creditDiscountPercent } from "./reseller";

test("edited default pricing changes purchase preview using configured thresholds", () => {
  const pricing = creditPricingInput.parse({ unitPriceCents: 2000, discountTiers: [{ minCredits: 100, percent: 12 }, { minCredits: 500, percent: 25 }] });
  expect(creditDiscountPercent(99, pricing.discountTiers)).toBe(0);
  expect(creditDiscountPercent(100, pricing.discountTiers)).toBe(12);
  expect(creditPackageCents(200, pricing.unitPriceCents, pricing.discountTiers)).toBe(352000);
  expect(creditPackageCents(500, 1000, pricing.discountTiers)).toBe(375000);
});
test("removing all discount tiers allows undiscounted purchases", () => {
  expect(creditPricingInput.safeParse({ unitPriceCents: 2000, discountTiers: [] }).success).toBe(true);
  expect(creditPackageCents(1000, 2000, [])).toBe(2000000);
});
test.each([
  { unitPriceCents: 0, discountTiers: [] },
  { unitPriceCents: 1500, discountTiers: [{ minCredits: 200, percent: 100 }] },
  { unitPriceCents: 1500, discountTiers: [{ minCredits: 200, percent: 20 }, { minCredits: 500, percent: 10 }] },
  { unitPriceCents: 1500, discountTiers: [{ minCredits: 300, percent: 10 }, { minCredits: 200, percent: 20 }] },
])("rejects invalid pricing %j", (data) => expect(creditPricingInput.safeParse(data).success).toBe(false));
import { creditOrderCents as orderCents, tierUnitPrice as unitFor } from "./reseller";
const table = [{ minCredits: 10, unitPriceCents: 1400 }, { minCredits: 25, unitPriceCents: 1300 }, { minCredits: 50, unitPriceCents: 1200 }, { minCredits: 100, unitPriceCents: 1100 }];
test("Master price table charges the reached tier per credit", () => {
  expect(orderCents(10, 1500, [], table)).toBe(14000);
  expect(orderCents(25, 1500, [], table)).toBe(32500);
  expect(orderCents(60, 1500, [], table)).toBe(72000);
  expect(orderCents(100, 1500, [], table)).toBe(110000);
  expect(unitFor(5, table)).toBe(1400);
});

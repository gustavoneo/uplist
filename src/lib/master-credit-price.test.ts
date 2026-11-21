import { expect, test } from "vitest";
import { creditPackageCents, masterCreditPriceInput } from "./reseller";

test("individual unit prices produce different totals for the same quantity", () => {
  expect(creditPackageCents(5, 1000)).toBe(5000);
  expect(creditPackageCents(5, 1250)).toBe(6250);
  expect(creditPackageCents(5)).toBe(7500);
});
test.each([[200, 180000], [300, 255000], [500, 400000], [1000, 700000]])("retains volume discount at %i credits with an individual unit price", (quantity, total) => {
  expect(creditPackageCents(quantity, 1000)).toBe(total);
});
test("rounds custom discounted totals to complete cents", () => {
  expect(creditPackageCents(301, 1001)).toBe(256106);
});
test("default reset accepts null and zero cannot create free credits", () => {
  const masterId = "00000000-0000-4000-8000-000000000001";
  expect(masterCreditPriceInput.safeParse({ masterId, unitPriceCents: null }).success).toBe(true);
  expect(masterCreditPriceInput.safeParse({ masterId, unitPriceCents: 0 }).success).toBe(false);
});
import { expect, it } from "vitest";
import { creditDiscountPercent, creditPackageCents, requestCreditsInput } from "./reseller";

it.each([[199, 0, 298500], [200, 10, 270000], [201, 10, 271350], [299, 10, 403650], [300, 15, 382500], [499, 15, 636225], [500, 20, 600000], [999, 20, 1198800], [1000, 30, 1050000], [1250, 30, 1312500]])("%i credits apply %i percent and cost %i cents", (credits, discount, cents) => {
  expect(creditDiscountPercent(credits)).toBe(discount);
  expect(creditPackageCents(credits)).toBe(cents);
});
it("accepts a custom quantity outside the original packages", () => {
  expect(requestCreditsInput.parse({ credits: 237, requestId: crypto.randomUUID() }).credits).toBe(237);
});
it.each([0, -1, 200.5, NaN, Infinity, 2045223])("rejects invalid custom quantity %s", (credits) => {
  expect(requestCreditsInput.safeParse({ credits, requestId: crypto.randomUUID() }).success).toBe(false);
});
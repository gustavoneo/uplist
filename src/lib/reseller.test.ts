import { expect, test } from "vitest";
import { activationPreview, effectiveStatus, planCredits } from "./reseller";

test("plan costs are Start 1, Pro 2, Master 3 credits", () => {
  expect([planCredits("start"), planCredits("pro"), planCredits("master")]).toEqual([1, 2, 3]);
});
test("confirmation shows the remaining balance and blocks insufficient credit", () => {
  expect(activationPreview(5, "pro")).toEqual({ cost: 2, remaining: 3, allowed: true });
  expect(activationPreview(2, "master")).toEqual({ cost: 3, remaining: -1, allowed: false });
});
test("an active account past its validity shows as expired", () => {
  const now = Date.parse("2026-11-18T00:00:00Z");
  expect(effectiveStatus("active", "2026-11-17T00:00:00Z", now)).toBe("expired");
  expect(effectiveStatus("active", "2026-12-17T00:00:00Z", now)).toBe("active");
  expect(effectiveStatus("pending", null, now)).toBe("pending");
});

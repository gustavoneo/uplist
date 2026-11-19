import { expect, it } from "vitest";
import { change, creditPerformance } from "./credit-performance";
const now = Date.parse("2026-11-19T12:00:00Z");
const rows = [
  { amount: -2, operation: "activation", created_at: "2026-11-18T10:00:00Z" },
  { amount: -1, operation: "upgrade", created_at: "2026-11-17T10:00:00Z" },
  { amount: 30, operation: "purchase", created_at: "2026-11-16T10:00:00Z" },
  { amount: -3, operation: "renewal", created_at: "2026-11-06T10:00:00Z" },
  { amount: 5, operation: "adjustment", created_at: "2026-11-18T10:00:00Z" },
];
it("counts credits used by activations, renewals and upgrades only within the period", () => {
  const p = creditPerformance(rows, 7, now);
  expect(p.current).toEqual({ used: 3, purchased: 30, activations: 1, renewals: 1 });
  expect(p.previous.used).toBe(3);
  expect(p.series).toHaveLength(7);
});
it("compares with the previous period and avoids invented percentages", () => {
  expect(change(3, 2)).toBe(50);
  expect(change(3, 0)).toBeNull();
});
import { expect, it } from "vitest";
import { summarizeUsage, usageFilterInput } from "./usage-insights";

it("aggregates recorded visits and distinct users per function without counting rows as actions", () => {
  const result = summarizeUsage([
    { user_id: "a", area: "clientes", day: "2026-11-18", visits: 4 },
    { user_id: "a", area: "clientes", day: "2026-11-17", visits: 2 },
    { user_id: "b", area: "clientes", day: "2026-11-18", visits: 3 },
    { user_id: "b", area: "paineis", day: "2026-11-18", visits: 5 },
  ]);
  expect(result).toEqual({ total: 14, users: 2, ranking: [{ area: "clientes", visits: 9, users: 2 }, { area: "paineis", visits: 5, users: 1 }], daily: [{ day: "2026-11-17", visits: 2 }, { day: "2026-11-18", visits: 12 }] });
});
it("filters the same function for ranking, total, users and daily values", () => {
  expect(summarizeUsage([{ user_id: "a", area: "clientes", day: "2026-11-18", visits: 3 }, { user_id: "b", area: "paineis", day: "2026-11-18", visits: 8 }], "clientes")).toMatchObject({ total: 3, users: 1, daily: [{ day: "2026-11-18", visits: 3 }] });
  expect(summarizeUsage([], "clientes").total).toBe(0);
});
it("accepts only supported periods and explicit valid account IDs", () => {
  expect(usageFilterInput.safeParse({ days: 30, userId: null }).success).toBe(true);
  expect(usageFilterInput.safeParse({ days: 365, userId: null }).success).toBe(false);
  expect(usageFilterInput.safeParse({ days: 7, userId: "any-account" }).success).toBe(false);
});
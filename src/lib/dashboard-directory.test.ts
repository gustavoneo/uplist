import { describe, expect, it } from "vitest";
import { directoryRows, expiresSoon, INITIAL_FILTER } from "./dashboard-directory";

const now = Date.parse("2026-11-18T19:13:00Z");
const rows = [
  {
    text: "Márcio Silva",
    status: "active",
    plan: "pro",
    master: "a",
    date: "2026-11-17T19:13:00Z",
    value: 5,
  },
  {
    text: "Ana",
    status: "pending",
    plan: "start",
    master: "b",
    date: "2026-10-01T00:00:00Z",
    value: 10,
  },
];
describe("dashboard directory", () => {
  it("combines accent-insensitive search with status, plan and Master filters", () => {
    expect(
      directoryRows(
        rows,
        { ...INITIAL_FILTER, search: "marcio", status: "active", plan: "pro", master: "a" },
        (r) => r,
        now,
      ).rows,
    ).toEqual([rows[0]]);
    expect(
      directoryRows(rows, { ...INITIAL_FILTER, search: "marcio", master: "b" }, (r) => r, now)
        .total,
    ).toBe(0);
  });
  it("filters loaded entries by rolling period without admitting missing or future dates", () => {
    expect(
      directoryRows(
        [...rows, { text: "Future", date: "2027-01-01" }, { text: "Unknown" }],
        { ...INITIAL_FILTER, period: "7" },
        (r) => r,
        now,
      ).rows,
    ).toEqual([rows[0]]);
  });
  it("sorts numeric values and clamps a stale page after narrowing results", () => {
    expect(
      directoryRows(rows, { ...INITIAL_FILTER, sort: "value", page: 8 }, (r) => r, now),
    ).toMatchObject({ rows: [rows[1], rows[0]], page: 1, pages: 1 });
    const many = Array.from({ length: 32 }, (_, i) => ({ text: String(i) }));
    expect(directoryRows(many, { ...INITIAL_FILTER, page: 3 }, (r) => r).rows).toEqual(
      many.slice(30),
    );
  });
  it("lists only active unexpired accounts in the upcoming seven-day attention window", () => {
    expect(expiresSoon("active", "2026-11-25T19:13:00Z", now)).toBe(true);
    expect(expiresSoon("active", "2026-11-25T19:13:01Z", now)).toBe(false);
    expect(expiresSoon("active", "2026-11-18T19:13:00Z", now)).toBe(false);
    expect(expiresSoon("suspended", "2026-11-20", now)).toBe(false);
  });
});

import { expect, it } from "vitest";
import { bulkSpacingMs, failedIds } from "./bulk-pacing";
it("small batches keep the normal pace", () => { expect(bulkSpacingMs(19)).toBe(0); });
it("20+ TVs add 0.8s between TVs", () => { expect(bulkSpacingMs(20)).toBe(800); });
it("50+ TVs add 1.5s between TVs", () => { expect(bulkSpacingMs(50)).toBe(1500); });
it("retry picks only failed TVs", () => { expect(failedIds({ a: { state: "ok" }, b: { state: "fail" }, c: { state: "skip" } })).toEqual(["b"]); });

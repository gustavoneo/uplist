import { expect, it } from "vitest";
import { planCapabilities, planBenefitsSchema, readPlanBenefits } from "./plan-benefits";

it("Start retains 50 devices and 50 TVs for bulk DNS", () => {
  expect(planCapabilities("start")).toEqual({ devices: 50, bulkDns: 50 });
});
it("Pro retains 300 devices and 300 TVs for bulk DNS", () => {
  expect(planCapabilities("pro")).toEqual({ devices: 300, bulkDns: 300 });
});
it("Master retains unlimited devices and bulk DNS", () => {
  expect(planCapabilities("master")).toEqual({ devices: Infinity, bulkDns: Infinity });
});
it("custom benefits never override the system limits", () => {
  expect(planBenefitsSchema.safeParse({ start: ["Grupo VIP"], devices: 999 }).success).toBe(false);
  expect(readPlanBenefits({ start: [" Grupo VIP "] })).toEqual({ start: ["Grupo VIP"] });
  expect(planCapabilities("start").devices).toBe(50);
});
it("empty benefits use no supplementary promises", () => {
  expect(readPlanBenefits(null)).toEqual({});
  expect(readPlanBenefits({ start: [] })).toEqual({ start: [] });
});
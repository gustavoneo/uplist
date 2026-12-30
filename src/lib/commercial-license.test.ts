import { expect, it } from "vitest";
import { commercialLicense } from "./commercial-license";
import { subscriptionDetails, licenseWarning } from "./license";
import { creditPackageCents, CREDIT_PACKAGES, displayAccount } from "./reseller";
import { planFor } from "./license-plans";

it("owner administration requires no token, trial or renewal", () => {
  expect(commercialLicense({ model: "owner", scope: "app", valid: true, status: "active", device_limit: null })).toMatchObject({ valid: true, token: null, trial: false, renew_url: null });
});

it("commercial master receives management without a direct subscription", () => {
  expect(commercialLicense({ model: "commercial_master", scope: "management", valid: true, status: "active", device_limit: 0 })).toMatchObject({ model: "commercial_master", scope: "management", trial: false, token: null });
});

it("only null identity falls through to direct licenses", () => {
  expect(commercialLicense(null)).toBeNull();
  expect(() => commercialLicense(undefined)).toThrow();
  expect(() => commercialLicense({ model: "unknown" })).toThrow();
});

it.each([["start", 50], ["pro", 300], ["master", null]] as const)("commercial %s has the exact device cap", (plan, cap) => {
  const license = commercialLicense({ model: "commercial_reseller", scope: "app", valid: true, status: "active", plan, device_limit: cap, expires_at: "2026-12-18T04:00:00Z" });
  expect(license?.deviceLimit).toBe(cap);
  expect(planFor(license?.plan_name, false).macs).toBe(cap ?? Infinity);
});

it("commercial reseller never receives external renewal links or direct warnings", () => {
  const license = commercialLicense({ model: "commercial_reseller", scope: "app", valid: true, status: "active", plan: "start", device_limit: 50 });
  if (!license) throw new Error("Missing license");
  expect(subscriptionDetails(license).renewalUrl).toBeNull();
  expect(licenseWarning({ ...license, reminder: "Pagar agora", days_until_due: 1 })).toBeNull();
});

it.each([[5, 7500], [10, 15000], [20, 30000], [50, 75000], [100, 150000]])("%i credits cost exactly %i cents", (credits, cents) => {
  expect(CREDIT_PACKAGES).toContain(credits);
  expect(creditPackageCents(credits)).toBe(cents);
});

it("grants app access as 3-day trial with 10 devices", () => {
  const l = commercialLicense({ model: "commercial_reseller", scope: "app", valid: true, status: "active", trial: true, expires_at: "2026-11-22T00:00:00Z", device_limit: 10 })!;
  expect(l.trial).toBe(true);
  expect(l.valid).toBe(true);
  expect(planFor(l.plan_name, l.trial).macs).toBe(10);
});

it("shows referral trials as trial, then expired", () => {
  const now = Date.parse("2026-11-20T00:00:00Z");
  expect(displayAccount({ status: "pending", valid_until: null, trial_until: "2026-11-22T00:00:00Z" }, now).status).toBe("trial");
  expect(displayAccount({ status: "pending", valid_until: null, trial_until: "2026-11-19T00:00:00Z" }, now).status).toBe("expired");
  expect(displayAccount({ status: "pending", valid_until: null, trial_until: null }, now).status).toBe("pending");
});

import { describe, expect, it } from "vitest";
import { needsOnboarding, ONBOARDING_VERSION } from "./onboarding";

describe("new-account acknowledgement", () => {
  it("requires confirmation for a new account", () => {
    expect(needsOnboarding("2026-11-12T12:00:00Z", null)).toBe(true);
  });
  it("does not interrupt existing accounts", () => {
    expect(needsOnboarding("2026-11-12T11:00:00Z", null)).toBe(false);
  });
  it("does not repeat after a saved confirmation", () => {
    expect(needsOnboarding("2026-11-12T12:00:00Z", { version: ONBOARDING_VERSION, acceptedAt: "2026-11-12T12:01:00Z" })).toBe(false);
  });
  it("does not accept an incomplete saved confirmation", () => {
    expect(needsOnboarding("2026-11-12T12:00:00Z", { version: ONBOARDING_VERSION })).toBe(true);
  });
});
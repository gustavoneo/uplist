import { describe, expect, it } from "vitest";
import { normalizeReferral, referralUrl } from "./referral";
describe("referral link", () => {
  it("builds the fixed signup link", () => expect(referralUrl("https://uplist.site", "abc123def0")).toBe("https://uplist.site/auth?ref=abc123def0"));
  it("rejects malformed codes", () => { expect(normalizeReferral("x'; drop")).toBe(""); expect(normalizeReferral(" ABC123def0 ")).toBe("abc123def0"); });
});

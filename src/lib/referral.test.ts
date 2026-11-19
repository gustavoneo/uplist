import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureReferral, claimStoredReferral, normalizeReferral, readReferral, referralUrl, saveReferral } from "./referral";
beforeEach(() => localStorage.clear());
describe("referral link", () => {
  it("builds the fixed signup link", () => expect(referralUrl("https://uplist.site", "abc123def0")).toBe("https://uplist.site/auth?ref=abc123def0"));
  it("rejects malformed codes", () => { expect(normalizeReferral("x'; drop")).toBe(""); expect(normalizeReferral(" ABC123def0 ")).toBe("abc123def0"); });
});
it("captures a root link before redirecting to authentication", () => {
  expect(captureReferral("?ref=MASTER123")).toBe("master123");
  expect(readReferral()).toBe("master123");
});
it("does not overwrite a valid saved link with malformed input", () => {
  saveReferral("master123");
  captureReferral("?ref=bad%20code");
  expect(readReferral()).toBe("master123");
});
it("does not claim anything for normal direct signup", async () => {
  const claim = vi.fn();
  await claimStoredReferral(claim);
  expect(claim).not.toHaveBeenCalled();
});
it.each([true, false])("clears the saved link after an authoritative server result %s", async (linked) => {
  saveReferral("master123");
  await claimStoredReferral(async () => ({ linked }));
  expect(readReferral()).toBe("");
});
it("retains the link and rejects entry on a request failure", async () => {
  saveReferral("master123");
  await expect(claimStoredReferral(async () => { throw new Error("offline"); })).rejects.toThrow("offline");
  expect(readReferral()).toBe("master123");
});
it("preserves a newer link captured during an older claim", async () => {
  saveReferral("master123");
  await claimStoredReferral(async () => { saveReferral("other456"); return { linked: true }; });
  expect(readReferral()).toBe("other456");
});

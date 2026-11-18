import { expect, it } from "vitest";
import { accountEntryPath } from "./account-entry";
it.each(["active", "suspended"])("a %s commercial Master enters Revenda, not direct trial", (status) => {
  expect(accountEntryPath({ master: { id: "commercial", status } })).toBe("/revenda");
});
it("keeps direct accounts at the existing app entry", () => {
  expect(accountEntryPath({ master: null })).toBe("/");
});
it("linked resellers enter Revenda instead of a direct subscription screen", () => {
  expect(accountEntryPath({ master: null, reseller: true })).toBe("/revenda");
});
it("existing-account invitees enter the consent screen before direct provisioning", () => {
  expect(accountEntryPath({ master: null, pendingInvites: 1 })).toBe("/revenda");
});
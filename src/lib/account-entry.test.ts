import { expect, it } from "vitest";
import { accountEntryPath, showResaleNavigation } from "./account-entry";
it.each(["active", "suspended"])("a %s commercial Master enters Revenda, not direct trial", (status) => {
  expect(accountEntryPath({ master: { id: "commercial", status } })).toBe("/revenda");
});
it("keeps direct accounts at the existing app entry", () => {
  expect(accountEntryPath({ master: null })).toBe("/");
});
it("Master clients enter UpLIST directly", () => {
  expect(accountEntryPath({ master: null, reseller: true })).toBe("/");
});
it("Master clients do not see resale navigation even with stale pending invites", () => {
  expect(showResaleNavigation({ master: null, reseller: true, pendingInvites: 1 })).toBe(false);
  expect(accountEntryPath({ master: null, reseller: true, pendingInvites: 1 })).toBe("/");
});
it("Masters retain resale navigation", () => {
  expect(showResaleNavigation({ master: { id: "master" }, reseller: false })).toBe(true);
});
it("unlinked invitees retain explicit consent access", () => {
  expect(showResaleNavigation({ master: null, pendingInvites: 1 })).toBe(true);
});
it("existing-account invitees enter the consent screen before direct provisioning", () => {
  expect(accountEntryPath({ master: null, pendingInvites: 1 })).toBe("/revenda");
});
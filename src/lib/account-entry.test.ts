import { expect, it } from "vitest";
import { accountEntryPath } from "./account-entry";
it.each(["active", "suspended"])("a %s commercial Master enters Revenda, not direct trial", (status) => {
  expect(accountEntryPath({ master: { id: "commercial", status } })).toBe("/revenda");
});
it("keeps direct accounts at the existing app entry", () => {
  expect(accountEntryPath({ master: null })).toBe("/");
});
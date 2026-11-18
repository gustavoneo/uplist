import { expect, it } from "vitest";
import { resellerContactInput } from "./reseller-contact";
const contact = { id: "00000000-0000-4000-8000-000000000001", name: "Parceiro", phone: "8592173306" };
it("accepts complete 10 or 11 digit phones and normalizes WhatsApp country codes", () => {
  expect(resellerContactInput.parse({ ...contact, phone: "+55 85 9217-3306" }).phone).toBe("8592173306");
  expect(resellerContactInput.parse({ ...contact, phone: "+55 11 98765-4321" }).phone).toBe("11987654321");
  expect(resellerContactInput.parse({ ...contact, phone: "(55) 98765-4321" }).phone).toBe("55987654321");
});
it("rejects incomplete contacts", () => {
  expect(resellerContactInput.safeParse({ ...contact, phone: "119" }).success).toBe(false);
  expect(resellerContactInput.safeParse({ ...contact, name: " " }).success).toBe(false);
});
it("only submits contact fields, never login or commercial entitlement", () => {
  expect(resellerContactInput.parse({ ...contact, email: "changed@example.test", plan: "master", status: "active", valid_until: "2099-01-01" })).toEqual(contact);
});
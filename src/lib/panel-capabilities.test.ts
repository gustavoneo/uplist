import { expect, it } from "vitest";
import { canMoveCustomer } from "./panel-capabilities";
import type { X3Customer } from "./x3";
const customer: X3Customer = { id: "c", username: "test", serverId: "s0", server: "", name: "", notes: "", expiry: "", owner: "", status: "" };
it("allows an actual destination in a panel with 28 servers", () => {
  const servers = Array.from({ length: 28 }, (_, i) => ({ id: `s${i}`, name: `Server ${i}`, packages: [{ id: "p", name: "Plano" }] }));
  expect(canMoveCustomer(customer, "s27", "p", servers)).toBe(true);
});
it("allows returned plans on a single server without modality keywords", () => {
  expect(canMoveCustomer(customer, "s0", "premium", [{ id: "s0", name: "Single", packages: [{ id: "premium", name: "Premium" }] }])).toBe(true);
});
it("allows one server offering distinct IPTV, P2P and hybrid modalities", () => {
  const servers = [{ id: "s0", name: "Single", packages: [{ id: "p", name: "IPTV" }, { id: "h", name: "Híbrido" }, { id: "p2", name: "P2P" }] }];
  expect(canMoveCustomer(customer, "s0", "h", servers)).toBe(true);
});
it("allows choosing a returned ordinary plan on the current server", () => {
  expect(canMoveCustomer(customer, "s0", "2", [{ id: "s0", name: "Single", packages: [{ id: "1", name: "IPTV 1 tela" }, { id: "2", name: "IPTV 2 telas" }] }])).toBe(true);
});
it("rejects unknown or missing destinations and plans", () => {
  const servers = [{ id: "s0", name: "A", packages: [{ id: "p", name: "IPTV" }] }, { id: "s1", name: "B", packages: [{ id: "q", name: "IPTV" }] }];
  expect(canMoveCustomer(customer, "s1", "q", servers)).toBe(true);
  expect(canMoveCustomer(customer, "s1", "unknown", servers)).toBe(false);
  expect(canMoveCustomer(customer, "unknown", "p", servers)).toBe(false);
  expect(canMoveCustomer(customer, "", "p", servers)).toBe(false);
  expect(canMoveCustomer(customer, "s0", "", servers)).toBe(false);
});
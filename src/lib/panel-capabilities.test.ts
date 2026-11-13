import { expect, it } from "vitest";
import { canChangeServer, canMoveCustomer } from "./panel-capabilities";
import type { X3Customer } from "./x3";
const customer: X3Customer = { id: "c", username: "test", serverId: "s0", server: "", name: "", notes: "", expiry: "", owner: "", status: "" };
it("allows a panel with 28 different servers", () => {
  expect(canChangeServer(Array.from({ length: 28 }, (_, i) => ({ id: `s${i}`, name: `Server ${i}`, packages: [] })))).toBe(true);
});
it("disables a single server without another modality", () => {
  expect(canChangeServer([{ id: "s0", name: "Single", packages: [{ id: "p", name: "IPTV" }] }])).toBe(false);
});
it("allows one server offering distinct IPTV, P2P and hybrid modalities", () => {
  const servers = [{ id: "s0", name: "Single", packages: [{ id: "p", name: "IPTV" }, { id: "h", name: "Híbrido" }, { id: "p2", name: "P2P" }] }];
  expect(canChangeServer(servers)).toBe(true);
  expect(canMoveCustomer(customer, "s0", "h", servers)).toBe(true);
});
it("does not treat multiple IPTV plans as multiple modalities", () => {
  expect(canChangeServer([{ id: "s0", name: "Single", packages: [{ id: "1", name: "IPTV 1 tela" }, { id: "2", name: "IPTV 2 telas" }] }])).toBe(false);
});
it("rejects an unknown destination plan and same-server ordinary moves", () => {
  const servers = [{ id: "s0", name: "A", packages: [{ id: "p", name: "IPTV" }] }, { id: "s1", name: "B", packages: [{ id: "q", name: "IPTV" }] }];
  expect(canMoveCustomer(customer, "s1", "q", servers)).toBe(true);
  expect(canMoveCustomer(customer, "s1", "unknown", servers)).toBe(false);
  expect(canMoveCustomer(customer, "s0", "p", servers)).toBe(false);
});
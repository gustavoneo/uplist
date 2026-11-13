import { expect, it } from "vitest";
import { announcementInput, areaInput, areaAvailable, assertMaster, userFeatureInput } from "./admin";

it("denies ordinary accounts access to Master operations", () => {
  expect(() => assertMaster(null)).toThrow("Acesso exclusivo do Master.");
  expect(() => assertMaster({ role: "user" })).toThrow();
});
it("denies Master operations when role verification fails", () => {
  expect(() => assertMaster({ role: "master" }, new Error("offline"))).toThrow();
});
it("accepts only the verified Master role", () => {
  expect(() => assertMaster({ role: "master" })).not.toThrow();
});
it("does not allow area settings to target the Master panel", () => {
  expect(() => areaInput.parse({ area: "master", enabled: true })).toThrow();
});
it("does not accept a browser-supplied role or owner when saving announcements", () => {
  expect(() => announcementInput.parse({ title: "Aviso", body: "Manutenção", published: true, created_by: "attacker", role: "master" })).toThrow();
});
it("blocks disabled common areas without restricting Master recovery access", () => {
  const settings = [{ area: "clientes", enabled: false }];
  expect(areaAvailable("/clientes", settings, false)).toBe(false);
  expect(areaAvailable("/clientes", settings, true)).toBe(true);
  expect(areaAvailable("/dns-propria", settings, false)).toBe(true);
});
it("an individual grant releases Clientes despite the general block", () => {
  expect(areaAvailable("/clientes", [{ area: "clientes", enabled: false }], false, [{ area: "clientes", enabled: true }])).toBe(true);
});
it("an individual block disables Clientes despite general availability", () => {
  expect(areaAvailable("/clientes", [{ area: "clientes", enabled: true }], false, [{ area: "clientes", enabled: false }])).toBe(false);
});
it("restoring the default follows general availability", () => {
  expect(areaAvailable("/clientes", [{ area: "clientes", enabled: false }], false, [])).toBe(false);
});
it("individual permissions never restrict Master", () => {
  expect(areaAvailable("/clientes", [], true, [{ area: "clientes", enabled: false }])).toBe(true);
});
it("user controls cannot grant Master or the private X3 panel", () => {
  for (const area of ["master", "painel-x3"]) expect(() => userFeatureInput.parse({ userId: "11111111-1111-4111-8111-111111111111", area, enabled: true })).toThrow();
});
it("allows individual Personalização and Migração grants", () => {
  for (const area of ["personalizacao", "migracao"]) expect(userFeatureInput.parse({ userId: "11111111-1111-4111-8111-111111111111", area, enabled: true }).enabled).toBe(true);
});
it("Migração remains denied until individually released and returns to denied after revocation", () => {
  expect(areaAvailable("/migracao", [], false)).toBe(false);
  expect(areaAvailable("/migracao", [], false, [{ area: "migracao", enabled: true }])).toBe(true);
  expect(areaAvailable("/migracao", [], false, [{ area: "migracao", enabled: false }])).toBe(false);
});
it("Personalização can be released only to selected accounts while blocked globally", () => {
  const settings = [{ area: "personalizacao", enabled: false }];
  expect(areaAvailable("/personalizacao", settings, false, [{ area: "personalizacao", enabled: true }])).toBe(true);
  expect(areaAvailable("/personalizacao", settings, false)).toBe(false);
});
it("generic server changes require migration and panel grants, not X3 owner identity", () => {
  const permissions = [{ area: "migracao", enabled: true }, { area: "paineis", enabled: true }];
  expect(areaAvailable("/troca-servidor", [], false, permissions)).toBe(true);
  expect(areaAvailable("/troca-servidor", [], false, permissions.slice(0, 1))).toBe(false);
  expect(areaAvailable("/troca-servidor", [], false, permissions.slice(1))).toBe(false);
  expect(areaAvailable("/troca-servidor", [], true)).toBe(true);
});
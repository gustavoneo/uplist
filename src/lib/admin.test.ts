import { describe, expect, it } from "vitest";
import { announcementInput, areaInput, areaAvailable, assertMaster, userFeatureInput } from "./admin";

it("denies ordinary accounts access to Master operations", () => {
  expect(() => assertMaster(null)).toThrow("Acesso exclusivo do Owner.");
  expect(() => assertMaster({ role: "user" })).toThrow();
});
it("denies Master operations when role verification fails", () => {
  expect(() => assertMaster({ role: "owner" }, new Error("offline"))).toThrow();
});
it("accepts only the verified Master role", () => {
  expect(() => assertMaster({ role: "owner" })).not.toThrow();
});
it("does not allow area settings to target the Master panel", () => {
  expect(() => areaInput.parse({ area: "master", enabled: true })).toThrow();
});
it("global panel shutdown blocks accounts without an individual release but preserves Master access", () => {
  const settings = [{ area: "paineis", enabled: false }];
  const permissions = [{ area: "paineis", enabled: true }, { area: "painel-x3", enabled: true }];
  expect(areaAvailable("/paineis", settings, false, [])).toBe(false);
  expect(areaAvailable("/paineis", settings, false, permissions)).toBe(true);
  expect(areaAvailable("/troca-servidor", settings, false, [])).toBe(false);
  expect(areaAvailable("/paineis", settings, true, permissions)).toBe(true);
});
it("panels are open to every account by default without any grant", () => {
  expect(areaAvailable("/paineis", [], false)).toBe(true);
  expect(areaAvailable("/paineis", [{ area: "paineis", enabled: true }], false)).toBe(true);
  expect(areaInput.parse({ area: "paineis", enabled: false })).toEqual({ area: "paineis", enabled: false });
});
it("does not accept a browser-supplied role or owner when saving announcements", () => {
  expect(() => announcementInput.parse({ title: "Aviso", body: "Manutenção", published: true, created_by: "attacker", role: "owner" })).toThrow();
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
it("user controls cannot grant Master", () => {
  expect(() => userFeatureInput.parse({ userId: "11111111-1111-4111-8111-111111111111", area: "master", enabled: true })).toThrow();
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
it("server changes require their own permission while panel access is open by default", () => {
  const permissions = [{ area: "painel-x3", enabled: true }, { area: "paineis", enabled: true }];
  expect(areaAvailable("/troca-servidor", [], false, permissions)).toBe(true);
  expect(areaAvailable("/troca-servidor", [], false, permissions.slice(0, 1))).toBe(true);
  expect(areaAvailable("/troca-servidor", [], false, permissions.slice(1))).toBe(false);
  expect(areaAvailable("/troca-servidor", [], true)).toBe(true);
  expect(areaAvailable("/troca-servidor", [], false, [{ area: "migracao", enabled: true }, { area: "paineis", enabled: true }])).toBe(false);
  expect(areaAvailable("/migracao", [], false, permissions)).toBe(false);
});
it("a global panel shutdown also blocks server changes without an individual panel release", () => {
  const settings = [{ area: "paineis", enabled: false }];
  const permissions = [{ area: "painel-x3", enabled: true }];
  expect(areaAvailable("/troca-servidor", settings, false, permissions)).toBe(false);
  expect(areaAvailable("/troca-servidor", settings, false, [...permissions, { area: "paineis", enabled: true }])).toBe(true);
});
it("Master can enable, disable or reset server change permission for a selected user", () => {
  for (const enabled of [true, false, null]) {
    expect(userFeatureInput.parse({ userId: "11111111-1111-4111-8111-111111111111", area: "painel-x3", enabled }).enabled).toBe(enabled);
  }
});
it("individual revocation blocks server changes and the legacy entry even when globally enabled", () => {
  const permissions = [{ area: "painel-x3", enabled: false }, { area: "paineis", enabled: true }];
  for (const path of ["/troca-servidor", "/painel-x3"]) expect(areaAvailable(path, [{ area: "painel-x3", enabled: true }], false, permissions)).toBe(false);
});
test("commercial master role never receives global administration", () => {
  expect(() => assertMaster({ role: "master" })).toThrow("Acesso exclusivo do Owner.");
});

describe("Loja de Apps release", () => {
  it("stays blocked by default and opens globally or per account", () => {
    expect(areaAvailable("/loja-apps", [], false)).toBe(false);
    expect(areaAvailable("/loja-apps", [], true)).toBe(true);
    expect(areaAvailable("/loja-apps", [{ area: "loja-apps", enabled: true }], false)).toBe(true);
    expect(areaAvailable("/loja-apps", [{ area: "loja-apps", enabled: true }], false, [{ area: "loja-apps", enabled: false }])).toBe(false);
    expect(areaAvailable("/loja-apps", [], false, [{ area: "loja-apps", enabled: true }])).toBe(true);
  });
});

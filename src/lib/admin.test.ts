import { expect, it } from "vitest";
import { announcementInput, areaInput, areaAvailable, assertMaster } from "./admin";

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
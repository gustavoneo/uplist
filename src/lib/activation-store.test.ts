import { describe, expect, it } from "vitest";
import { activationCatalog, activationPreference, activationPurchasesEnabled, activationStoreAccess } from "./activation-store";

describe("private activation store preparation", () => {
  it("admits only Owner, never commercial Master or clients", () => {
    expect(activationStoreAccess("owner")).toBe(true);
    for (const role of ["master", "reseller", "admin", undefined]) expect(activationStoreAccess(role)).toBe(false);
  });
  it("keeps purchases disabled even when catalog apps are selected", () => {
    expect(activationCatalog([{ slug: "bob-player", enabled: true, salePrice: 30 }]).find((app) => app.slug === "bob-player")?.enabled).toBe(true);
    expect(activationPurchasesEnabled()).toBe(false);
  });
  it("uses all 187 supplied apps with cost plus R$15 and default off", () => {
    const apps = activationCatalog();
    expect(apps).toHaveLength(187);
    expect(new Set(apps.map((app) => app.slug)).size).toBe(187);
    expect(apps.every((app) => !app.enabled && app.salePrice === app.costPrice + 15)).toBe(true);
    expect(apps.find((app) => app.slug === "bob-player")).toMatchObject({ costPrice: 11.5, salePrice: 26.5 });
  });
  it("validates saved price and known catalog identity", () => {
    expect(activationPreference.safeParse({ slug: "bob-player", enabled: true, salePrice: -1 }).success).toBe(false);
    expect(activationPreference.safeParse({ slug: "unknown", enabled: true, salePrice: 30 }).success).toBe(false);
  });
});
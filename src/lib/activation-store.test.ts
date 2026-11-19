import { describe, expect, it } from "vitest";
import { activationCatalog, activationPreference, activationStoreAudience, activationPreferences, activationPurchasesEnabled, activationStoreAccess } from "./activation-store";

describe("private activation store preparation", () => {
  it("admits only Owner, never commercial Master or clients", () => {
    expect(activationStoreAccess("owner")).toBe(true);
    for (const role of ["master", "reseller", "admin", undefined]) expect(activationStoreAccess(role)).toBe(false);
  });
  it("keeps purchases disabled even when catalog apps are selected", () => {
    expect(activationCatalog([{ slug: "bob-player", enabled: true, salePrice: 30 }]).find((app) => app.slug === "bob-player")?.enabled).toBe(true);
    expect(activationPurchasesEnabled()).toBe(false);
  });
  it("uses all 195 official apps with example sale prices and default off", () => {
    const apps = activationCatalog();
    expect(apps).toHaveLength(195);
    expect(new Set(apps.map((app) => app.slug)).size).toBe(195);
    expect(apps.every((app) => !app.enabled && [11, 11.5, 12].includes(app.salePrice))).toBe(true);
    expect(apps.find((app) => app.slug === "bob-player")).toMatchObject({ costPrice: 11.5, salePrice: 11 });
  });
  it("accepts preferences for the complete 195-app catalog", () => {
    expect(activationPreferences.parse(activationCatalog().map(({ slug, enabled, salePrice }) => ({ slug, enabled, salePrice })))).toHaveLength(195);
  });
  it("retains historical preferences without exposing retired apps or permitting new edits", () => {
    const rows = activationPreferences.parse([{ slug: "clouddy", enabled: true, salePrice: 50 }, { slug: "assist-pro", enabled: true, salePrice: 45 }]);
    expect(rows[0]).toEqual({ slug: "clouddy", enabled: true, salePrice: 50 });
    expect(activationCatalog(rows).some((app) => app.slug === "clouddy")).toBe(false);
    expect(activationCatalog(rows).find((app) => app.slug === "assist-pro")).toMatchObject({ enabled: true, salePrice: 45, costPrice: 11, released: true });
    expect(activationPreference.safeParse(rows[0]).success).toBe(false);
  });
  it("allows the Owner to select every one of the 195 official apps", () => {
    const rows = activationCatalog().map(({ slug, salePrice }) => activationPreference.parse({ slug, enabled: true, salePrice }));
    expect(rows).toHaveLength(195);
    expect(activationCatalog(rows).filter((app) => app.enabled)).toHaveLength(195);
    expect(activationPreference.safeParse({ slug: "assist-pro", enabled: true, salePrice: 30 }).success).toBe(true);
    expect(activationStoreAudience()).toBe("owner");
  });
  it("validates saved price and known catalog identity", () => {
    expect(activationPreference.safeParse({ slug: "bob-player", enabled: true, salePrice: -1 }).success).toBe(false);
    expect(activationPreference.safeParse({ slug: "unknown", enabled: true, salePrice: 30 }).success).toBe(false);
  });
  it("lets the Owner override an app cost while keeping catalog cost as default", () => {
    const rows = activationPreferences.parse([{ slug: "bob-player", enabled: true, salePrice: 30, costPrice: 9 }]);
    expect(activationCatalog(rows).find((app) => app.slug === "bob-player")).toMatchObject({ costPrice: 9, salePrice: 30 });
    expect(activationCatalog([]).find((app) => app.slug === "bob-player")?.costPrice).toBe(11.5);
    expect(activationPreference.safeParse({ slug: "bob-player", enabled: true, salePrice: 30, costPrice: -1 }).success).toBe(false);
  });
});

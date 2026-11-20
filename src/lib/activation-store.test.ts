import { describe, expect, it } from "vitest";
import { activationCatalog, activationPreference, activationStoreAudience, activationPreferences, activationPurchasesEnabled, activationStoreAccess, selectAllActivationApps } from "./activation-store";

describe("private activation store preparation", () => {
  it("explicitly selects all 200 apps while preserving custom prices and historical settings", () => {
    const saved = [{ slug: "bob-player", enabled: false, salePrice: 27, costPrice: 8 }, { slug: "clouddy", enabled: false, salePrice: 50 }];
    const next = selectAllActivationApps(saved);
    expect(activationCatalog(next).filter((app) => app.enabled)).toHaveLength(200);
    expect(next.find((app) => app.slug === "bob-player")).toEqual({ slug: "bob-player", enabled: true, salePrice: 27, costPrice: 8 });
    expect(next.find((app) => app.slug === "clouddy")).toEqual(saved[1]);
    expect(selectAllActivationApps(next)).toEqual(next);
    expect(activationPurchasesEnabled()).toBe(false);
  });
  it("admits only Owner, never commercial Master or clients", () => {
    expect(activationStoreAccess("owner")).toBe(true);
    for (const role of ["master", "reseller", "admin", undefined]) expect(activationStoreAccess(role)).toBe(false);
  });
  it("keeps purchases disabled even when catalog apps are selected", () => {
    expect(activationCatalog([{ slug: "bob-player", enabled: true, salePrice: 30 }]).find((app) => app.slug === "bob-player")?.enabled).toBe(true);
    expect(activationPurchasesEnabled()).toBe(false);
  });
  it("uses all 200 supplied apps with cost plus R$ 5 sale prices and default off", () => {
    const apps = activationCatalog();
    expect(apps).toHaveLength(200);
    expect(new Set(apps.map((app) => app.slug)).size).toBe(200);
    expect(apps.every((app) => !app.enabled && app.salePrice === app.costPrice + 5)).toBe(true);
    expect(apps.find((app) => app.slug === "bob-player")).toMatchObject({ costPrice: 11.5, salePrice: 16.5 });
    expect(apps.find((app) => app.slug === "a-plus-player")).toMatchObject({ costPrice: 11, salePrice: 16 });
    expect(apps.find((app) => app.slug === "ai-player")).toMatchObject({ costPrice: 12.5, salePrice: 17.5 });
    expect(apps.find((app) => app.slug === "fenix-player")).toMatchObject({ costPrice: 15, salePrice: 20 });
    expect(apps.find((app) => app.slug === "duplecast-iptv")).toMatchObject({ costPrice: 21.5, salePrice: 26.5 });
  });
  it("accepts preferences for the complete 200-app catalog", () => {
    expect(activationPreferences.parse(activationCatalog().map(({ slug, enabled, salePrice }) => ({ slug, enabled, salePrice })))).toHaveLength(200);
  });
  it("adds the five supplied apps at R$ 11 cost and R$ 16 sale without automatic selection", () => {
    for (const slug of ["box-player-pro", "redcine", "foco-xplay-pro", "fun-play-pro", "nuvtv"]) {
      expect(activationCatalog().find((app) => app.slug === slug)).toMatchObject({ costPrice: 11, salePrice: 16, enabled: false, released: true });
    }
  });
  it("retains historical preferences without exposing retired apps or permitting new edits", () => {
    const rows = activationPreferences.parse([{ slug: "clouddy", enabled: true, salePrice: 50 }, { slug: "assist-pro", enabled: true, salePrice: 45 }]);
    expect(rows[0]).toEqual({ slug: "clouddy", enabled: true, salePrice: 50 });
    expect(activationCatalog(rows).some((app) => app.slug === "clouddy")).toBe(false);
    expect(activationCatalog(rows).find((app) => app.slug === "assist-pro")).toMatchObject({ enabled: true, salePrice: 45, costPrice: 11, released: true });
    expect(activationPreference.safeParse(rows[0]).success).toBe(false);
  });
  it("allows the Owner to select every one of the 200 official apps", () => {
    const rows = activationCatalog().map(({ slug, salePrice }) => activationPreference.parse({ slug, enabled: true, salePrice }));
    expect(rows).toHaveLength(200);
    expect(activationCatalog(rows).filter((app) => app.enabled)).toHaveLength(200);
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

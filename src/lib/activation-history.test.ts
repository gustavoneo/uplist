import { expect, it } from "vitest";
import { filterActivationApps, filterActivationHistory } from "./activation-history";

it("finds only matching apps regardless of case, whitespace or accents", () => {
  const apps = [{ name: "BOB PLAYER" }, { name: "IBO XPLAYER" }, { name: "Aplicação TV" }];
  expect(filterActivationApps(apps, " bob ")).toEqual([apps[0]]);
  expect(filterActivationApps(apps, "aplicacao")).toEqual([apps[2]]);
  expect(filterActivationApps(apps, "missing")).toEqual([]);
  expect(filterActivationApps(apps, "")).toEqual(apps);
});

it("filters saved history by customer, phone, app and actual expiry without inventing missing dates", () => {
  const entries = [
    { id: "a", appName: "BOB PLAYER", mac: "AA", customerName: "Alice", customerPhone: "(21) 99999-1234", activatedAt: "2026-11-20T00:00:00Z", expiresAt: "2027-11-20T00:00:00Z", salePrice: 11 },
    { id: "b", appName: "IBO", mac: "BB", activatedAt: "2026-11-19T00:00:00Z", salePrice: 12 },
  ];
  const now = Date.parse("2026-11-20T00:00:00Z");
  expect(filterActivationHistory(entries, "21999991234", "", "all", false, now).map((entry) => entry.id)).toEqual(["a"]);
  expect(filterActivationHistory(entries, "", "", "unknown", false, now).map((entry) => entry.id)).toEqual(["b"]);
  expect(filterActivationHistory(entries, "alice", "BOB PLAYER", "active", false, now).map((entry) => entry.id)).toEqual(["a"]);
  expect(filterActivationHistory(entries, "", "", "expired", false, now)).toEqual([]);
  expect(filterActivationHistory(entries, "", "", "all", true, now).map((entry) => entry.id)).toEqual(["b", "a"]);
});
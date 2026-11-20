import { expect, it } from "vitest";
import { filterActivationApps } from "./activation-history";

it("finds only matching apps regardless of case, whitespace or accents", () => {
  const apps = [{ name: "BOB PLAYER" }, { name: "IBO XPLAYER" }, { name: "Aplicação TV" }];
  expect(filterActivationApps(apps, " bob ")).toEqual([apps[0]]);
  expect(filterActivationApps(apps, "aplicacao")).toEqual([apps[2]]);
  expect(filterActivationApps(apps, "missing")).toEqual([]);
  expect(filterActivationApps(apps, "")).toEqual(apps);
});
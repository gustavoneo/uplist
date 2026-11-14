import { expect, it } from "vitest";
import { panelTypeEnabled, panelTypeSettingInput } from "./panels";

it("registration defaults keep Koffice disabled and Sigma/ProGestor enabled", () => {
  expect(panelTypeEnabled("koffice", [])).toBe(false);
  expect(panelTypeEnabled("sigma", [])).toBe(true);
  expect(panelTypeEnabled("progestor", [])).toBe(true);
});
it("each global switch controls only its panel type", () => {
  const settings = [{ area: "panel-type:koffice", enabled: true }, { area: "panel-type:sigma", enabled: false }];
  expect(panelTypeEnabled("koffice", settings)).toBe(true);
  expect(panelTypeEnabled("sigma", settings)).toBe(false);
  expect(panelTypeEnabled("progestor", settings)).toBe(true);
  expect(panelTypeEnabled("unknown", settings)).toBe(false);
});
it("panel switches cannot change area grants or accept unknown types", () => {
  expect(panelTypeSettingInput.safeParse({ area: "paineis", enabled: true }).success).toBe(false);
  expect(panelTypeSettingInput.safeParse({ area: "panel-type:unknown", enabled: true }).success).toBe(false);
});
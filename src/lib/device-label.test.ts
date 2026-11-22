import { describe, it, expect } from "vitest";
import { deviceLabel } from "./device-label";

const device = { appId: "king-4k", mac: "aa:bb:cc:dd:ee:ff" };

describe("deviceLabel", () => {
  it("names the app and the MAC of the device being removed", () => {
    expect(deviceLabel(device)).toBe("KING 4K (AA:BB:CC:DD:EE:FF)");
  });

  it("never falls back to the client's name", () => {
    const label = deviceLabel({ ...device, appId: "app-inexistente" });
    expect(label).toContain("app-inexistente");
    expect(label).toContain("AA:BB:CC:DD:EE:FF");
  });
});

import { expect, it } from "vitest";
import { capLoginFields, isValidDeviceIdentifier } from "./device-identifier";

const uuid = "12345678-ABCD-1234-ABCD-123456789ABC";
it("accepts a complete Windows UUID only for CAP PLAYER", () => {
  expect(isValidDeviceIdentifier("cap-player", uuid)).toBe(true);
  expect(isValidDeviceIdentifier("abe-player", uuid)).toBe(false);
  expect(isValidDeviceIdentifier("cap-player", "12345678-ABCD")).toBe(false);
  expect(isValidDeviceIdentifier("cap-player", "ZZ345678-ABCD-1234-ABCD-123456789ABC")).toBe(false);
});
it("retains normal MAC access for CAP and existing players", () => {
  expect(isValidDeviceIdentifier("cap-player", "AA:BB:CC:DD:EE:FF")).toBe(true);
  expect(isValidDeviceIdentifier("fun-play", "SR:UN:NZ:QM:91:2J")).toBe(true);
});
it("sends the official Windows flag with UUID login but not MAC login", () => {
  expect(capLoginFields(uuid, "123456")).toEqual({ mac_address: uuid, device_key: "123456", windows_user: "on" });
  expect(capLoginFields("AA:BB:CC:DD:EE:FF", "123456")).toEqual({ mac_address: "AA:BB:CC:DD:EE:FF", device_key: "123456" });
});
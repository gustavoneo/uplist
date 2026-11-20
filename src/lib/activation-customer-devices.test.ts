import { expect, it } from "vitest";
import { activationDeviceAppId, matchingActivationDevices } from "./activation-customer-devices";
import type { Client } from "./clients";
const device = (id: string, appId: string, mac: string): Client => ({ id, appId, mac, name: "Gustavo", key: "", lastAccess: 0, playlists: [] });
it("matches Gustavo's IBO Smarters device without borrowing an IBO Player MAC", () => {
  const devices = [device("a", "ibo-smarters", "AA:BB:CC:DD:EE:FF"), device("b", "ibo-player", "11:22:33:44:55:66")];
  expect(matchingActivationDevices(devices, "ibo-smarters-player").map((row) => row.id)).toEqual(["a"]);
  expect(activationDeviceAppId("ibo-player-vitalicio")).toBe("ibo-player");
  expect(matchingActivationDevices(devices, "ibo-player-smarter")).toEqual([]);
});
it("retains both matching devices for explicit choice and excludes empty MACs", () => {
  const devices = [device("a", "bob-player", "AA"), device("b", "bob-player", "BB"), device("c", "bob-player", " ")];
  expect(matchingActivationDevices(devices, "bob-player").map((row) => row.id)).toEqual(["a", "b"]);
});
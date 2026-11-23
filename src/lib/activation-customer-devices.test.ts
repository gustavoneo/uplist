import { expect, it } from "vitest";
import { activationDeviceAppId, matchingActivationDevices } from "./activation-customer-devices";
import type { Client } from "./clients";
const device = (id: string, appId: string, mac: string): Client => ({ id, appId, mac, name: "Gustavo", key: "", lastAccess: 0, playlists: [] });
it("IPTV PLAY activation never borrows the MAC from IPTV PLAYER or IPTV PLAYERIO", () => {
  const devices = [device("play", "iptv-play", "AA:BB:CC:DD:EE:FF"), device("player", "iptv-player", "AA:BB:CC:DD:EE:FF"), device("playerio", "iptv-playerio", "AA:BB:CC:DD:EE:FF")];
  expect(activationDeviceAppId("iptv-play")).toBe("iptv-play");
  expect(matchingActivationDevices(devices, "iptv-play").map((row) => row.id)).toEqual(["play"]);
});
it("BOX LITE activation matches only BOX LITE, never BOX PRIME or BOX PLAYER", () => {
  const devices = [device("lite", "box-lite", "AA:BB:CC:DD:EE:FF"), device("prime", "box-prime", "AA:BB:CC:DD:EE:FF"), device("box", "box-player", "AA:BB:CC:DD:EE:FF")];
  expect(activationDeviceAppId("box-lite")).toBe("box-lite");
  expect(matchingActivationDevices(devices, "box-lite").map((row) => row.id)).toEqual(["lite"]);
});
it("BOX PRIME activation matches only BOX PRIME applications, never BOX PLAYER", () => {
  const devices = [device("prime", "box-prime", "AA:BB:CC:DD:EE:FF"), device("box", "box-player", "11:22:33:44:55:66")];
  expect(activationDeviceAppId("box-prime")).toBe("box-prime");
  expect(matchingActivationDevices(devices, "box-prime").map((row) => row.id)).toEqual(["prime"]);
});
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
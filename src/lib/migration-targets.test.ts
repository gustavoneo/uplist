import { expect, it } from "vitest";
import { matchingDevices, savedSourceUrl } from "./migration-targets";
import type { Client } from "./clients";
const device = (id: string, url: string): Client => ({ id, name: id, appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", lastAccess: 0, playlists: [{ id: "p", name: "TV", url, status: "active" }] });
it("only matches TVs with the old playlist origin and username", () => {
  const a = "https://old.example/get.php?username=one&password=test";
  expect(matchingDevices([device("yes", a), device("wrong-host", a.replace("old.example", "other.example")), device("wrong-user", a.replace("one", "two"))], a).map((client) => client.id)).toEqual(["yes"]);
});
it("does not guess a source URL when the same username exists on two hosts", () => {
  const a = "https://old.example/get.php?username=one&password=test";
  expect(savedSourceUrl([device("a", a), device("b", a.replace("old.example", "other.example"))], "one")).toBeNull();
  expect(savedSourceUrl([device("a", a)], "one")).toBe(a);
});
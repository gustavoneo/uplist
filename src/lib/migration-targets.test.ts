import { expect, it } from "vitest";
import { matchingCustomerDevices, matchingDevices, savedSourceUrl } from "./migration-targets";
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
it("offers all apps with the source customer's phone, including other DNS and empty playlists", () => {
  const url = "https://old.example/get.php?username=one&password=test";
  const clients = [
    { ...device("source", url), whatsapp: "(11) 99999-1111" },
    { ...device("other-dns", url.replace("old.example", "other.example")), whatsapp: "11999991111" },
    { ...device("empty", url), whatsapp: "11999991111", playlists: [] },
    { ...device("unrelated", url.replace("one", "two")), whatsapp: "11999992222" },
  ];
  expect(matchingCustomerDevices(clients, url).map((client) => client.id)).toEqual(["source", "other-dns", "empty"]);
});
it("uses the existing name group only without a phone and does not include other customers", () => {
  const url = "https://old.example/get.php?username=one&password=test";
  const clients = [
    { ...device("source", url), name: " Catarina " },
    { ...device("same-person", url), name: "catarina", playlists: [] },
    { ...device("different-phone", url), name: "Catarina", whatsapp: "11999992222", playlists: [] },
  ];
  expect(matchingCustomerDevices(clients, url).map((client) => client.id)).toEqual(["source", "same-person"]);
});
it("retains the customer apps after the source device is saved with its new playlist", () => {
  const oldUrl = "https://old.example/get.php?username=one&password=test";
  const clients = [
    { ...device("source", oldUrl.replace("old.example", "new.example").replace("username=one", "username=new-user")), whatsapp: "11999991111" },
    { ...device("other", oldUrl), whatsapp: "11999991111", playlists: [] },
  ];
  expect(matchingCustomerDevices(clients, oldUrl, ["source"]).map((client) => client.id)).toEqual(["source", "other"]);
  expect(matchingCustomerDevices(clients, oldUrl)).toEqual([]);
});
it("offers the customer's apps when the panel source DNS differs from every saved app", () => {
  const panelUrl = "http://bestcx.example/get.php?username=353293380&password=sample";
  const savedUrl = "http://redpro.example/get.php?username=353293380&password=sample";
  const clients = [
    { ...device("source", savedUrl), name: "Gustavo Pacheco", whatsapp: "11999991111" },
    { ...device("ibo", savedUrl), name: "Gustavo Pacheco", whatsapp: "11999991111", playlists: [] },
    { ...device("other", savedUrl.replace("353293380", "other")), whatsapp: "11999992222" },
  ];
  expect(matchingCustomerDevices(clients, panelUrl).map((client) => client.id)).toEqual(["source", "ibo"]);
});
it("does not guess a customer when the same username belongs to different saved people", () => {
  const panelUrl = "https://panel.example/get.php?username=shared&password=sample";
  const clients = [
    { ...device("a", panelUrl.replace("panel.example", "one.example")), whatsapp: "11999991111" },
    { ...device("b", panelUrl.replace("panel.example", "two.example")), whatsapp: "11999992222" },
  ];
  expect(matchingCustomerDevices(clients, panelUrl)).toEqual([]);
  expect(matchingCustomerDevices(clients, clients[0]?.playlists[0]?.url ?? "").map((client) => client.id)).toEqual(["a"]);
});
import { expect, it } from "vitest";
import { directoryInput, directoryAppIds, directoryResult, legacyDirectory } from "./client-directory";
import type { Client } from "./clients";
const device = (i: number, extra: Partial<Client> = {}): Client => ({ id: `d${i}`, name: `Customer ${i}`, whatsapp: `2190000${String(i).padStart(4, "0")}`, appId: "ibo-player", mac: `AA:BB:CC:DD:EE:${String(i).padStart(2, "0")}`, key: "", lastAccess: 0, playlists: [], ...extra });
const input = (extra = {}) => directoryInput.parse(extra);

it("pages customers, not devices, and retains every app of a matched person", () => {
  const all = [device(1), device(2, { name: "Customer 1", whatsapp: device(1).whatsapp, appId: "bob-player" }), ...Array.from({ length: 25 }, (_, i) => device(i + 3))];
  const first = legacyDirectory(all, input());
  expect(first.groups).toHaveLength(25);
  expect(first.groups[0]?.apps.map((c) => c.id)).toEqual(["d1", "d2"]);
  expect(first.usage).toEqual({ people: 26, macs: 27 });
  const second = legacyDirectory(all, input({ page: 2 }));
  expect(second.groups).toHaveLength(1);
  expect(second.groups[0]?.apps[0]?.id).toBe("d27");
});
it("searches name case-insensitively", () => expect(legacyDirectory([device(1), device(2)], input({ query: "CUSTOMER 1" })).groups.map((g) => g.name)).toEqual(["Customer 1"]));
it("searches phone digits independent of formatting", () => expect(legacyDirectory([device(1, { whatsapp: "(21) 98888-7777" }), device(2)], input({ query: "98888-7777" })).groups).toHaveLength(1));
it("searches formatted and compact MAC addresses", () => expect(legacyDirectory([device(1), device(2)], input({ query: "aabbccddee01" })).groups[0]?.apps[0]?.id).toBe("d1"));
it("matches app names through the sole catalog and keeps sibling apps", () => {
  expect(directoryAppIds("BoB")).toContain("bob-player");
  const all = [device(1), device(2, { name: "Customer 1", whatsapp: device(1).whatsapp, appId: "bob-player" })];
  expect(legacyDirectory(all, input({ query: "bob" })).groups[0]?.apps).toHaveLength(2);
});
it("combines app filter and search without shrinking the global usage", () => {
  const result = legacyDirectory([device(1), device(2, { appId: "bob-player" })], input({ app: "ibo-player", query: "Customer 2" }));
  expect(result.total).toBe(0);
  expect(result.usage).toEqual({ people: 2, macs: 2 });
});
it("clamps a page after deletions and permits 25 or 50 per page", () => {
  expect(legacyDirectory([device(1)], input({ page: 3 })).page).toBe(1);
  expect(directoryInput.safeParse({ pageSize: 100 }).success).toBe(false);
  expect(input({ pageSize: 50 }).pageSize).toBe(50);
});
it("normalizes nullable database fields to the existing client contract", () => {
  const result = directoryResult.parse({ groups: [{ key: "a", name: "A", whatsapp: null, apps: [{ ...device(1), whatsapp: null, notes: null, playlists: [{ id: "p", name: "TV", url: "url", pin: null, locked: false, status: "active" }] }] }], total: 1, page: 1, pageSize: 25, usage: { people: 1, macs: 1 } });
  expect(result.groups[0]?.apps[0]?.whatsapp).toBeUndefined();
  expect(result.groups[0]?.apps[0]?.playlists[0]?.pin).toBeUndefined();
});
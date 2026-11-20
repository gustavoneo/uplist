import { expect, it } from "vitest";
import { migrationContact } from "./migration-contact";
import type { Client } from "./clients";
const url = "https://old.example/get.php?username=one&password=test";
const client: Client = { id: "tv", name: "Maria", whatsapp: "+258 84 812 3551", appId: "ibo-player", mac: "AA:BB:CC:DD:EE:FF", key: "sample", lastAccess: 0, playlists: [{ id: "p", name: "Old", url, status: "active" }] };
it("carries the source customer's name and international phone", () => {
  expect(migrationContact([client], url)).toEqual({ name: "Maria", whatsapp: "+258 84 812 3551" });
});
it("refuses contacts when two different people match the same source", () => {
  expect(migrationContact([client, { ...client, id: "other", name: "João", whatsapp: "11999991111" }], url)).toBeNull();
});
it("does not choose an arbitrary conflicting contact across one person's devices", () => {
  expect(migrationContact([client, { ...client, id: "other", name: "João" }], url)).toBeNull();
});
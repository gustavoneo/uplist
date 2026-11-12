import { expect, it } from "vitest";
import { diffClients } from "./client-changes";
import type { Client } from "./clients";
const c: Client = { id: "one", name: "Ana", appId: "ibo-player", mac: "AA", key: "", lastAccess: 0, playlists: [{ id: "p", name: "TV", url: "old", status: "active" }] };
it("sends only the edited field, never the full account list", () => {
  const result = diffClients([c], [{ ...c, notes: "Sala" }]);
  expect(result).toEqual([{ id: "one", create: false, before: { notes: null }, changes: { notes: "Sala" }, playlists: [] }]);
});
it("edits only one playlist URL without replacing sibling playlists", () => {
  const result = diffClients([c], [{ ...c, playlists: [{ ...c.playlists[0] as Client["playlists"][number], url: "new" }] }]);
  expect(result[0]?.changes).toEqual({});
  expect(result[0]?.playlists).toEqual([{ id: "p", create: false, before: { url: "old" }, changes: { url: "new" } }]);
});
it("marks deletions explicitly and leaves unchanged rows out", () => {
  expect(diffClients([c, { ...c, id: "two" }], [c])).toMatchObject([{ id: "two", remove: true, changes: {} }]);
  expect(diffClients([c], [c])).toEqual([]);
});
it("includes only new playlist data on creation", () => {
  expect(diffClients([], [c])[0]).toMatchObject({ id: "one", create: true, playlists: [{ id: "p", create: true }] });
});
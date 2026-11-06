import { describe, it, expect } from "vitest";
import { groupClients, type Client } from "./clients";
const mk = (id: string, name: string, whatsapp?: string): Client => ({ id, name, whatsapp, appId: "x", mac: "", key: "", lastAccess: 0, playlists: [] });
describe("groupClients", () => {
  it("joins records with the same phone into one person", () => {
    const g = groupClients([mk("1", "Gustavo Pacheco", "(21)99999-9999"), mk("2", "Gustavo Pacheco", "21999999999"), mk("3", "Ana", "(11)88888-8888")]);
    expect(g).toHaveLength(2);
    expect(g[0]!.apps.map((a) => a.id)).toEqual(["1", "2"]);
  });
});

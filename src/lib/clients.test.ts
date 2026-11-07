import { describe, it, expect } from "vitest";
import { groupClients, updateClientDetails, trialLimitError as tle, type Client, type Client as C } from "./clients";
const mk = (id: string, name: string, whatsapp?: string): Client => ({ id, name, whatsapp, appId: "x", mac: "", key: "", lastAccess: 0, playlists: [] });
describe("groupClients", () => {
  it("joins records with the same phone into one person", () => {
    const g = groupClients([mk("1", "Gustavo Pacheco", "(21)99999-9999"), mk("2", "Gustavo Pacheco", "21999999999"), mk("3", "Ana", "(11)88888-8888")]);
    expect(g).toHaveLength(2);
    expect(g[0]!.apps.map((a) => a.id)).toEqual(["1", "2"]);
  });
});

const mk2 = (i: number, phone: string): C => ({ id: `c${i}`, name: `P${phone}`, whatsapp: phone, appId: "a", mac: `m${i}`, key: "k", lastAccess: 0, playlists: [] });
describe("limites do teste grátis", () => {
  it("bloqueia o 6º cliente", () => {
    const all = [1, 2, 3, 4, 5].map((i) => mk2(i, `2199999000${i}`));
    expect(tle(all, mk2(6, "21999990006"))).toContain("5 clientes");
    expect(tle(all, mk2(6, "21999990001"))).toBeNull();
  });
  it("bloqueia o 11º MAC", () => {
    const all = Array.from({ length: 10 }, (_, i) => mk2(i, `2199999000${i % 5}`));
    expect(tle(all, mk2(99, "21999990001"))).toContain("10 MACs");
  });
});

import { trialLimitReached } from "./clients";
describe("edit client details", () => {
  it("updates all the person's devices and preserves apps, lists and other clients", () => {
    const all = [mk("1", "Gustavo", "21999999999"), mk("2", "Gustavo", "21999999999"), mk("3", "Ana", "11988888888")];
    all[0] = { ...all[0] as Client, mac: "AA:BB:CC:DD:EE:FF", key: "123", notes: "Sala", playlists: [{ id: "p1", name: "TV", url: "https://example.com/list", status: "active" }] };
    const updated = updateClientDetails(all, ["1", "2"], " Gustavo Silva ", "(21)98888-7777");
    expect(updated.slice(0, 2).map((c) => [c.name, c.whatsapp])).toEqual([["Gustavo Silva", "(21)98888-7777"], ["Gustavo Silva", "(21)98888-7777"]]);
    expect(updated[0]).toMatchObject({ mac: "AA:BB:CC:DD:EE:FF", key: "123", notes: "Sala", playlists: all[0]?.playlists });
    expect(updated[2]).toBe(all[2]);
    expect(groupClients(updated)).toHaveLength(2);
  });
});
describe("bloqueio após limite do teste", () => {
  it("trava com 5 clientes ou 10 MACs", () => {
    expect(trialLimitReached([1, 2, 3, 4].map((i) => mk2(i, `2199999000${i}`)))).toBe(false);
    expect(trialLimitReached([1, 2, 3, 4, 5].map((i) => mk2(i, `2199999000${i}`)))).toBe(true);
    expect(trialLimitReached(Array.from({ length: 10 }, (_, i) => mk2(i, "21999990001")))).toBe(true);
  });
});

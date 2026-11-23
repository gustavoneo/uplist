import { describe, expect, it } from "vitest";
import { findClientsByPhone, type Client } from "./clients";

const c = (id: string, name: string, whatsapp?: string): Client => ({ id, name, whatsapp, appId: "a", mac: "", key: "", lastAccess: 0, playlists: [] });

describe("findClientsByPhone", () => {
  const all = [c("1", "João", "(11) 98888-7777"), c("2", "João", "(21) 97777-6666"), c("3", "Maria")];
  it("matches by phone even when pasted with +55, not by name", () => {
    expect(findClientsByPhone(all, "+55 11 98888-7777").map((x) => x.id)).toEqual(["1"]);
  });
  it("returns nothing for incomplete phones", () => {
    expect(findClientsByPhone(all, "11988")).toEqual([]);
  });
});

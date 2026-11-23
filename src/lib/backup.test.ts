import { describe, expect, it } from "vitest";
import { buildBackup, mergeValue, parseBackup } from "./backup";

describe("backup restore", () => {
  it("preserves IPTV PLAY identity, Device Key and playlists through JSON backup restore", () => {
    const app = { id: "play", appId: "iptv-play", name: "Test", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [{ id: "list", name: "Test", url: "https://example.com/list.m3u", status: "active" }] };
    const backup = buildBackup([{ key: "toolpro.clients", value: [app] }]);
    expect(parseBackup(JSON.parse(JSON.stringify({ data: backup })))?.clientes).toEqual([app]);
  });
  it("preserves BOX LITE identity, Device Key and playlists in a backup round trip", () => {
    const app = { id: "lite", appId: "box-lite", name: "Test", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [{ id: "list", name: "Test", url: "https://example.com/list.m3u", status: "active" }] };
    const backup = buildBackup([{ key: "toolpro.clients", value: [app] }]);
    expect(parseBackup(JSON.parse(JSON.stringify({ data: backup })))?.clientes).toEqual([app]);
  });
  it("preserves BOX PRIME identity and saved playlists through JSON backup parsing", () => {
    const app = { id: "prime", appId: "box-prime", name: "Test", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [{ id: "list", name: "Test", url: "https://example.com/list.m3u", status: "active" }] };
    const backup = buildBackup([{ key: "toolpro.clients", value: [app] }]);
    const restored = parseBackup(JSON.parse(JSON.stringify({ data: backup })));
    expect(restored?.clientes).toEqual([app]);
  });
  it("keeps existing records not in the file and updates matching ones", () => {
    const out = mergeValue([{ id: "a", n: 1 }, { id: "b", n: 1 }], [{ id: "b", n: 2 }, { id: "c", n: 3 }]);
    expect(out).toEqual([{ id: "a", n: 1 }, { id: "b", n: 2 }, { id: "c", n: 3 }]);
  });
  it("rejects files without saved data", () => {
    expect(parseBackup({ foo: 1 })).toBeNull();
    expect(parseBackup({ data: buildBackup([{ key: "toolpro.clients", value: [{ id: "x" }] }]) })?.clientes).toHaveLength(1);
  });
});

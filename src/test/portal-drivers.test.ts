import { describe, expect, it } from "vitest";
import { extractPlaylists, extractToken, getDriver, macFor } from "@/lib/portal-drivers";

describe("portal drivers", () => {
  it("QuickPlayer family uses upper-case MAC", () => {
    expect(macFor(getDriver("qplay")!, "aa:bb:cc:dd:ee:ff")).toBe("AA:BB:CC:DD:EE:FF");
  });
  it("9xTream and Bob use lower-case MAC", () => {
    expect(macFor(getDriver("9xtream-4k-player")!, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(macFor(getDriver("bob-player")!, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
  });
  it("reads playlists from response.message.playlists", () => {
    const r = extractPlaylists({ message: { playlists: [{ id: 7, name: "Lista", url: "http://x/get.php", is_protected: true }] } });
    expect(r).toEqual([{ id: "7", name: "Lista", url: "http://x/get.php", protected: true }]);
  });
  it("finds a nested login token", () => {
    expect(extractToken({ data: { token: "abcdefghijk" } })).toBe("abcdefghijk");
  });
});

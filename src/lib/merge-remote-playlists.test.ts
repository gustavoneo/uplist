import { describe, expect, it } from "vitest";
import { mergeRemotePlaylists } from "./clients";

describe("mergeRemotePlaylists", () => {
  it("keeps the URL and PIN sent by UpLIST when the portal hides a protected list", () => {
    const local = [{ id: "tmp", name: "Sala", url: "https://example.com/list", pin: "1234", status: "active" as const }];
    expect(mergeRemotePlaylists(local, [{ id: "p1", name: "Sala", url: "", protected: true }]))
      .toEqual([{ id: "p1", name: "Sala", url: "https://example.com/list", fromUplist: true, locked: true, status: "protected", pin: "1234" }]);
  });
  it("leaves lists not sent by UpLIST hidden", () => {
    expect(mergeRemotePlaylists([], [{ id: "p1", name: "X", url: "", protected: true }])[0]?.url).toBe("");
  });
});

import { expect, it, vi } from "vitest";
import { resolvePlaylistPanel, samePlaylistCustomer } from "./panel-playlist-origin";
const url = "https://slim.example/get.php?username=one&password=test";
it("binds SlimPlus by returned origin, not the identical X3 username", async () => {
  const read = vi.fn(async (id: string) => ({ customers: [{ id: "c", username: "one", url: id === "slim" ? url : "https://x3.example/get.php?username=one&password=test" }], lastPage: 1 }));
  expect(await resolvePlaylistPanel(url, ["x3", "slim"], read, vi.fn())).toBe("slim");
});
it("binds X3 from a later page's returned customer playlist", async () => {
  const x3 = "https://x3.example/get.php?username=one&password=test";
  const playlist = vi.fn().mockResolvedValue(x3);
  expect(await resolvePlaylistPanel(x3, ["x3"], async (_id, page) => ({ customers: page === 2 ? [{ id: "c", username: "one" }] : [], lastPage: 2 }), playlist)).toBe("x3");
  expect(playlist).toHaveBeenCalledWith("x3", "c");
});
it("blocks unknown origins rather than defaulting to a connected panel", async () => {
  await expect(resolvePlaylistPanel(url, ["x3"], async () => ({ customers: [{ id: "c", username: "one", url: "https://x3.example/get.php?username=one" }], lastPage: 1 }), vi.fn())).rejects.toThrow("identificar");
});
it("blocks ambiguous connections rather than choosing the first", async () => {
  await expect(resolvePlaylistPanel(url, ["slim-a", "slim-b"], async () => ({ customers: [{ id: "c", username: "one", url }], lastPage: 1 }), vi.fn())).rejects.toThrow("Mais de uma");
});
it("requires both playlist origin and username for internal change", () => {
  expect(samePlaylistCustomer(url, url)).toBe(true);
  expect(samePlaylistCustomer(url, url.replace("one", "other"))).toBe(false);
  expect(samePlaylistCustomer(url, url.replace("slim.example", "x3.example"))).toBe(false);
});
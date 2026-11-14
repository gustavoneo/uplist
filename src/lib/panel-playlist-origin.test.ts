import { expect, it, vi } from "vitest";
import { AmbiguousPlaylistPanelError, resolvePlaylistPanel, samePlaylistCustomer } from "./panel-playlist-origin";
const url = "https://slim.example/get.php?username=one&password=test";
it("binds SlimPlus by returned origin, not the identical X3 username", async () => {
  const read = vi.fn(async (id: string) => ({ customers: [{ id: "c", username: "one", url: id === "slim" ? url : "https://x3.example/get.php?username=one&password=test" }], lastPage: 1 }));
  expect(await resolvePlaylistPanel(url, ["x3", "slim"], read, vi.fn())).toBe("slim");
});
it("binds X3 from a later page's username without requiring a playlist read", async () => {
  const x3 = "https://x3.example/get.php?username=one&password=test";
  const playlist = vi.fn().mockResolvedValue(x3);
  expect(await resolvePlaylistPanel(x3, ["x3"], async (_id, page) => ({ customers: page === 2 ? [{ id: "c", username: "one" }] : [], lastPage: 2 }), playlist)).toBe("x3");
  expect(playlist).not.toHaveBeenCalled();
});
it("finds username 153828 in the panel even when the playlist DNS differs", async () => {
  const read = vi.fn(async () => ({ customers: [{ id: "customer", username: "153828", url: "https://panel-dns.example/get.php?username=153828" }], lastPage: 1 }));
  expect(await resolvePlaylistPanel("http://cinemaxhub.xyz/get.php?username=153828", ["slim"], read, vi.fn())).toBe("slim");
  expect(read).toHaveBeenCalledWith("slim", 1, "153828");
});
it("blocks ambiguous connections rather than choosing the first", async () => {
  await expect(resolvePlaylistPanel(url, ["slim-a", "slim-b"], async () => ({ customers: [{ id: "c", username: "one", url }], lastPage: 1 }), vi.fn())).rejects.toMatchObject({ connectionIds: ["slim-a", "slim-b"] });
});
it("matches panel customers by exact username regardless of DNS or protocol", () => {
  expect(samePlaylistCustomer(url, url)).toBe(true);
  expect(samePlaylistCustomer(url, url.replace("one", "other"))).toBe(false);
  expect(samePlaylistCustomer(url, url.replace("slim.example", "x3.example").replace("https:", "http:"))).toBe(true);
});
it("blocks the same username on multiple panels when DNS cannot disambiguate", async () => {
  await expect(resolvePlaylistPanel(url, ["slim", "x3"], async (id) => ({ customers: [{ id: "c", username: "one", url: `https://${id}-other.example/get.php?username=one` }], lastPage: 1 }), vi.fn())).rejects.toBeInstanceOf(AmbiguousPlaylistPanelError);
});
it("never matches a partial username or selects a panel without that user", async () => {
  await expect(resolvePlaylistPanel(url, ["slim"], async () => ({ customers: [{ id: "c", username: "one-other" }], lastPage: 1 }), vi.fn())).rejects.toThrow("identificar");
});
it("blocks duplicate exact usernames inside the selected connection", async () => {
  await expect(resolvePlaylistPanel(url, ["slim"], async () => ({ customers: [{ id: "a", username: "one" }, { id: "b", username: "one" }], lastPage: 1 }), vi.fn())).rejects.toThrow("Mais de um cliente");
});
it("continues after a refused SlimPlus session and finds 153828 on Vellaris page 2", async () => {
  const read = vi.fn(async (id: string, page: number) => {
    if (id === "slim") throw new Error("Sessão não aceita. Conecte novamente.");
    return { customers: page === 2 ? [{ id: "v-client", username: "153828" }] : [], lastPage: 2 };
  });
  expect(await resolvePlaylistPanel("http://cinemaxhub.xyz/get.php?username=153828", ["slim", "vellaris"], read, vi.fn())).toBe("vellaris");
  expect(read).toHaveBeenCalledWith("vellaris", 2, "153828");
});
it("does not discard Vellaris when a later connection fails", async () => {
  expect(await resolvePlaylistPanel(url, ["vellaris", "x3"], async (id) => {
    if (id === "x3") throw new Error("Rede indisponível");
    return { customers: [{ id: "v", username: "one" }], lastPage: 1 };
  }, vi.fn())).toBe("vellaris");
});
it("names the failed panel when no other connection finds the user", async () => {
  await expect(resolvePlaylistPanel(url, ["vellaris", "slim"], async (id) => {
    if (id === "vellaris") throw new Error("Sessão recusada. Conecte novamente.");
    return { customers: [], lastPage: 1 };
  }, vi.fn(), (id) => id === "vellaris" ? "Vellaris" : "SlimPlus")).rejects.toThrow("Vellaris: Sessão recusada");
});
it("discards incomplete connection scans and continues searching other panels", async () => {
  expect(await resolvePlaylistPanel(url, ["slim", "vellaris"], async (id, page) => {
    if (id === "slim" && page === 2) throw new Error("Falha na página 2");
    return { customers: [{ id, username: "one" }], lastPage: id === "slim" ? 2 : 1 };
  }, vi.fn())).toBe("vellaris");
});
it("deduplicates the same customer ID repeated across pages", async () => {
  expect(await resolvePlaylistPanel(url, ["vellaris"], async () => ({ customers: [{ id: "v", username: "one" }], lastPage: 2 }), vi.fn())).toBe("vellaris");
});
it("continues optional DNS lookup after an error but still blocks ambiguous usernames", async () => {
  await expect(resolvePlaylistPanel(url, ["slim", "vellaris"], async (id) => ({ customers: [{ id, username: "one" }], lastPage: 1 }), async () => { throw new Error("Detalhe indisponível"); })).rejects.toMatchObject({ connectionIds: ["slim", "vellaris"] });
});
it("never offers a panel with duplicate customer usernames or a nonmatching panel as a candidate", async () => {
  await expect(resolvePlaylistPanel(url, ["slim", "duplicate", "other", "x3"], async (id) => ({
    customers: id === "other" ? [{ id: "other", username: "other" }] : id === "duplicate"
      ? [{ id: "a", username: "one" }, { id: "b", username: "one" }]
      : [{ id, username: "one" }], lastPage: 1,
  }), async () => null)).rejects.toMatchObject({ connectionIds: ["slim", "x3"] });
});
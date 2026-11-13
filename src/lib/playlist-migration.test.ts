import { expect, it, vi } from "vitest";
import { assertPlaylistUserAbsent } from "./playlist-migration";
const url = "https://old.example/get.php?username=marcelino&password=test";

it("blocks the playlist username even when it occurs on a later destination page", async () => {
  const read = vi.fn().mockResolvedValueOnce({ customers: [{ username: "marcelino-other" }], pages: 2 })
    .mockResolvedValueOnce({ customers: [{ username: "marcelino" }], pages: 2 });
  await expect(assertPlaylistUserAbsent(url, read)).rejects.toThrow("já está neste painel");
  expect(read).toHaveBeenNthCalledWith(2, 2, "marcelino");
});
it("allows migration when only similar usernames exist in the destination", async () => {
  const read = vi.fn().mockResolvedValue({ customers: [{ username: "marcelino-other" }], pages: 1 });
  await expect(assertPlaylistUserAbsent(url, read)).resolves.toBeUndefined();
  expect(read).toHaveBeenCalledWith(1, "marcelino");
});
it("fails closed when destination reads fail or the playlist lacks a username", async () => {
  const read = vi.fn().mockRejectedValue(new Error("Sessão expirada"));
  await expect(assertPlaylistUserAbsent(url, read)).rejects.toThrow("Sessão expirada");
  read.mockClear();
  await expect(assertPlaylistUserAbsent("https://old.example/get.php", read)).rejects.toThrow("usuário válido");
  expect(read).not.toHaveBeenCalled();
});
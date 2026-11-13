import { playlistIdentity } from "./migration-targets";

/** Read only the exact playlist user; never expose or select the destination directory. */
export async function assertPlaylistUserAbsent(
  url: string,
  readPage: (page: number, username: string) => Promise<{ customers: { username: string }[]; pages: number }>,
): Promise<void> {
  const identity = playlistIdentity(url);
  if (!identity) throw new Error("A playlist precisa conter um usuário válido para verificar o destino.");
  let page = 1;
  let pages = 1;
  do {
    const result = await readPage(page, identity.username);
    if (result.customers.some((customer) => customer.username === identity.username)) {
      throw new Error(`O cliente/usuário ${identity.username} já está neste painel. A migração não será realizada.`);
    }
    pages = result.pages;
    if (!Number.isInteger(pages) || pages < page) throw new Error("Não foi possível verificar o usuário no painel de destino.");
    page++;
  } while (page <= pages);
}
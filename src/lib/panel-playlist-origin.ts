import { playlistIdentity } from "./migration-targets";

export function samePlaylistCustomer(expected: string, returned: string): boolean {
  const source = playlistIdentity(expected), actual = playlistIdentity(returned);
  return !!source && !!actual && source.origin === actual.origin && source.username === actual.username;
}

/** Resolve only from panel-returned playlists, never panel labels or a username alone. */
export async function resolvePlaylistPanel(
  url: string,
  connectionIds: string[],
  read: (id: string, page: number, username: string) => Promise<{ customers: { id: string; username: string; url?: string }[]; lastPage: number }>,
  playlist: (id: string, customerId: string) => Promise<string | null>,
): Promise<string> {
  const identity = playlistIdentity(url);
  if (!identity) throw new Error("A lista atual não identifica um cliente válido.");
  const matches: string[] = [];
  for (const id of connectionIds) {
    let page = 1, pages = 1;
    let found = false;
    do {
      const result = await read(id, page, identity.username);
      pages = result.lastPage;
      if (!Number.isInteger(pages) || pages < page) throw new Error("Não foi possível verificar o painel de origem.");
      for (const customer of result.customers.filter((row) => row.username === identity.username)) {
        const returned = customer.url ?? await playlist(id, customer.id);
        if (returned && samePlaylistCustomer(url, returned)) found = true;
      }
      page++;
    } while (page <= pages);
    if (found) matches.push(id);
  }
  if (matches.length !== 1) throw new Error(matches.length ? "Mais de uma conexão corresponde à lista atual. A troca foi bloqueada." : "Não foi possível identificar o painel da lista atual. Conecte o painel de origem em Painéis; para outro painel, use Migração entre painéis.");
  const id = matches[0];
  if (!id) throw new Error("Painel de origem não identificado.");
  return id;
}
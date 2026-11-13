import { playlistIdentity } from "./migration-targets";

export function samePlaylistCustomer(expected: string, returned: string): boolean {
  const source = playlistIdentity(expected), actual = playlistIdentity(returned);
  return !!source && !!actual && source.username === actual.username;
}

/** Search authenticated panel customers by username; DNS only disambiguates connections. */
export async function resolvePlaylistPanel(
  url: string,
  connectionIds: string[],
  read: (id: string, page: number, username: string) => Promise<{ customers: { id: string; username: string; url?: string }[]; lastPage: number }>,
  playlist: (id: string, customerId: string) => Promise<string | null>,
): Promise<string> {
  const identity = playlistIdentity(url);
  if (!identity) throw new Error("A lista atual não identifica um cliente válido.");
  const matches: { id: string; customers: { id: string; url?: string }[] }[] = [];
  for (const id of connectionIds) {
    let page = 1, pages = 1;
    const customers: { id: string; url?: string }[] = [];
    do {
      const result = await read(id, page, identity.username);
      pages = result.lastPage;
      if (!Number.isInteger(pages) || pages < page) throw new Error("Não foi possível verificar o painel de origem.");
      customers.push(...result.customers.filter((row) => row.username === identity.username));
      page++;
    } while (page <= pages);
    if (customers.length) matches.push({ id, customers });
  }
  let resolved = matches;
  if (matches.length > 1) {
    const exact: typeof matches = [];
    for (const match of matches) {
      for (const customer of match.customers) {
        const returned = customer.url ?? await playlist(match.id, customer.id);
        if (returned && playlistIdentity(returned)?.origin === identity.origin && samePlaylistCustomer(url, returned)) {
          exact.push(match);
          break;
        }
      }
    }
    if (exact.length) resolved = exact;
  }
  if (resolved.length !== 1) throw new Error(resolved.length ? "Mais de uma conexão corresponde à lista atual. A troca foi bloqueada." : "Não foi possível identificar o painel da lista atual. Conecte o painel de origem em Painéis; para outro painel, use Migração entre painéis.");
  const match = resolved[0];
  if (match && match.customers.length !== 1) throw new Error("Mais de um cliente corresponde ao usuário da lista. A troca foi bloqueada.");
  const id = match?.id;
  if (!id) throw new Error("Painel de origem não identificado.");
  return id;
}
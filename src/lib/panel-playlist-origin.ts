import { playlistIdentity } from "./migration-targets";

export class AmbiguousPlaylistPanelError extends Error {
  constructor(public readonly connectionIds: string[]) {
    super("O usuário da lista foi encontrado em mais de um painel. Escolha o painel atual do cliente.");
    this.name = "AmbiguousPlaylistPanelError";
  }
}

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
  connectionName: (id: string) => string = (id) => id,
): Promise<string> {
  const identity = playlistIdentity(url);
  if (!identity) throw new Error("A lista atual não identifica um cliente válido.");
  const matches: { id: string; customers: { id: string; url?: string }[] }[] = [];
  const failures: string[] = [];
  for (const id of connectionIds) {
    try {
      let page = 1, pages = 1;
      const customers = new Map<string, { id: string; url?: string }>();
      do {
        const result = await read(id, page, identity.username);
        pages = result.lastPage;
        if (!Number.isInteger(pages) || pages < page) throw new Error("Não foi possível verificar todas as páginas do painel.");
        for (const customer of result.customers.filter((row) => row.username === identity.username)) customers.set(customer.id, customer);
        page++;
      } while (page <= pages);
      if (customers.size) matches.push({ id, customers: [...customers.values()] });
    } catch (error) {
      failures.push(`${connectionName(id)}: ${error instanceof Error ? error.message : "Não foi possível consultar este painel."}`);
    }
  }
  let resolved = matches;
  if (matches.length > 1) {
    const exact: typeof matches = [];
    for (const match of matches) {
      for (const customer of match.customers) {
        let returned: string | null | undefined;
        try { returned = customer.url ?? await playlist(match.id, customer.id); }
        catch { continue; /* An optional DNS lookup cannot interrupt the other connections. */ }
        if (returned && playlistIdentity(returned)?.origin === identity.origin && samePlaylistCustomer(url, returned)) {
          exact.push(match);
          break;
        }
      }
    }
    if (exact.length) resolved = exact;
  }
  if (!resolved.length && failures.length) throw new Error(`Não foi possível localizar o usuário nos painéis consultados. ${failures.join(" ")}`);
  if (resolved.length > 1) {
    const candidates = resolved.filter((match) => match.customers.length === 1).map((match) => match.id);
    if (candidates.length) throw new AmbiguousPlaylistPanelError(candidates);
    throw new Error("Mais de um cliente corresponde ao usuário da lista. A troca foi bloqueada.");
  }
  if (!resolved.length) throw new Error("Não foi possível identificar o painel da lista atual. Conecte o painel de origem em Painéis; para outro painel, use Migração entre painéis.");
  const match = resolved[0];
  if (match && match.customers.length !== 1) throw new Error("Mais de um cliente corresponde ao usuário da lista. A troca foi bloqueada.");
  const id = match?.id;
  if (!id) throw new Error("Painel de origem não identificado.");
  return id;
}
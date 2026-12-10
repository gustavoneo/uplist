import { panelCanTrySigma, panelPageInput, panelCustomerName, PANEL_PAGE_SIZE, type PanelCustomer } from "./panels";
import { z } from "zod";
import { parseServers, parsePackages, parseMigrationItems, parseCustomers, findM3u, x3EditBody } from "./x3";
import { canMoveCustomer } from "./panel-capabilities";
import { parseTrialServers, pickPlaylistTemplate, parseTrialResult, trialRequest } from "./sigma-trial";
import type { X3Customer, X3Server } from "./x3";
import { SIGMA_RELAY_SECRET, SIGMA_RELAY_URL } from "./sigma-relay";
import { parseRenewCustomer, parseRenewPackages, parseRenewQuote, parseRenewResult, renewRequest } from "./sigma-renew";

const object = z.record(z.unknown());
const text = (value: unknown) => value == null ? "" : String(value);
export type SigmaSession = { token: string; balance: string; username?: string | undefined };
export type SigmaDirectory = { customers: PanelCustomer[]; total: number; page: number; pages: number };
export class SigmaSessionExpiredError extends Error {}
class SigmaHttpError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function callRaw(origin: string, path: string, token?: string, body?: Record<string, unknown>, method = body ? "POST" : "GET", relay = false) {
  if (!panelCanTrySigma({ engine: "sigma", panel_url: origin }))
    throw new Error("Este endereço Sigma ainda não foi habilitado para tentativa de conexão.");
  let response: Response;
  try {
    response = await fetch(relay ? `${SIGMA_RELAY_URL}/api${path}` : `${origin}/api${path}`, {
      method,
      mode: "cors",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(relay ? { "X-Target-Origin": origin, "X-Relay-Secret": SIGMA_RELAY_SECRET } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error("O navegador não conseguiu acessar o painel. A proteção do servidor, a permissão de acesso entre sites ou a rede pode impedir o login; abrir o painel não transfere a sessão para o UpLIST.");
  }
  if (response.status === 401) throw new SigmaSessionExpiredError("Usuário, senha ou sessão não aceitos pelo painel. Conecte novamente.");
  const step = path === "/auth/login" ? "login" : path === "/auth/me" ? "confirmação da conta" : "consulta ou ação";
  if (response.status === 403)
    throw new Error(`O painel recusou o acesso na etapa de ${step} (HTTP 403). Pode ser uma restrição de acesso ou verificação de segurança; a conexão não foi confirmada.`);
  if (response.status === 419) {
    if (token) throw new SigmaSessionExpiredError(`O painel recusou a sessão na etapa de ${step} (HTTP 419). Conecte novamente.`);
    throw new Error("O painel exige uma sessão ou verificação de segurança para aceitar o login (HTTP 419). A conexão não foi confirmada.");
  }
  if (response.status === 422)
    throw new Error(`O painel não aceitou os dados enviados na etapa de ${step} (HTTP 422). Confira usuário e senha; o painel também pode exigir um código de verificação.`);
  if (!response.ok) throw new SigmaHttpError(`O painel não concluiu a consulta ${path.split("?")[0]} (HTTP ${response.status}).`, response.status);
  try { return await response.json() as unknown; }
  catch { throw new Error("O painel não retornou uma resposta de conexão válida."); }
}
async function call(origin: string, path: string, token?: string, body?: Record<string, string>) {
  return object.parse(await callRaw(origin, path, token, body));
}

const identifier = z.string().min(1).max(160).regex(/^[a-zA-Z0-9_-]+$/);
export const sigmaMigrationInput = z.object({
  batchId: identifier, serverId: identifier, packageId: identifier,
  ids: z.array(identifier).min(1).refine((ids) => new Set(ids).size === ids.length),
});
export const sigmaMigration = {
  servers: async (origin: string, token: string) => {
    const reply = await callRaw(origin, "/servers", token);
    const servers = parseServers(reply);
    if (!servers.length) throw new Error("A consulta /api/servers não retornou destinos reconhecidos. Confira se sua conta tem servidores disponíveis no painel.");
    return servers;
  },
  packages: async (origin: string, token: string, serverId: string) => {
    const id = identifier.parse(serverId);
    // Read-only alternatives already used by the original X3 adapter; never retry writes or auth failures.
    for (const path of [`/servers/${id}/packages`, `/packages?serverId=${id}`, "/packages"]) {
      try {
        const packages = parsePackages(await callRaw(origin, path, token));
        if (packages.length) return packages;
      } catch (error) {
        if (!(error instanceof SigmaHttpError) || ![404, 405].includes(error.status)) throw error;
      }
    }
    throw new Error("O painel não retornou planos nas consultas disponíveis para este servidor.");
  },
  create: async (origin: string, token: string, urls: string) => {
    const lines = urls.trim().split(/\r?\n/).map((line) => z.string().url().max(2000).parse(line.trim()));
    if (!lines.length || lines.some((line) => !/^https?:\/\//i.test(line))) throw new Error("Informe listas HTTP ou HTTPS válidas.");
    const reply = object.parse(await callRaw(origin, "/customermigrations", token, { urls: lines.join("\n") }));
    const inner = object.safeParse(reply["data"]);
    const batchId = identifier.parse(reply["id"] ?? (inner.success ? inner.data["id"] : undefined));
    return { batchId, items: parseMigrationItems(reply) };
  },
  list: async (origin: string, token: string, batchId: string) =>
    parseMigrationItems(await callRaw(origin, `/customermigrations/${identifier.parse(batchId)}/list`, token)),
  approve: async (origin: string, token: string, input: z.infer<typeof sigmaMigrationInput>) => {
    const data = sigmaMigrationInput.parse(input);
    const reply = object.parse(await callRaw(origin, `/customermigrations/${data.batchId}/approve`, token,
      { server_id: data.serverId, package_id: data.packageId, ids: data.ids }, "PUT"));
    if (reply["success"] === false || reply["ok"] === false || reply["error"])
      throw new Error("O Sigma recusou a aprovação. Confira o lote no próprio painel antes de tentar novamente.");
    return { url: findM3u(reply), reply };
  },
};

async function filteredCustomers(origin: string, token: string, page: number, username: string, serverId: string) {
  const input = panelPageInput.parse({ page, search: username });
  const params = new URLSearchParams({ page: String(input.page), perPage: "25", username: input.search, serverId });
  return parseCustomers(await callRaw(origin, `/customers?${params}`, token));
}
const USERNAME_SCAN_PAGES = 40;
const foldText = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
/** Users often type the customer's name; match it accent/case-insensitively when no username matches. */
function byCustomerName<T extends { name?: string }>(rows: T[], search: string): T[] {
  const term = foldText(search);
  return term ? rows.filter((row) => foldText(row.name ?? "").includes(term)) : [];
}
/** True when the panel really applied the search: every row matches the typed username or name. Some Sigma servers ignore the filter and return everyone. */
function panelFiltered(rows: { username: string; name?: string }[], search: string) {
  const term = search.trim().toLowerCase(), folded = foldText(search);
  return rows.length > 0 && rows.every((row) => row.username.toLowerCase().includes(term) || foldText(row.name ?? "").includes(folded));
}
/** Read-only fallback for panels whose username filter returns nothing: scan the unfiltered list (bounded) and match locally, exact first. */
async function scanByUsername(origin: string, token: string, username: string, serverId: string) {
  const term = username.trim().toLowerCase();
  const seen = new Map<string, X3Customer>();
  let page = 1, last = 1;
  do {
    const result = await filteredCustomers(origin, token, page, "", serverId);
    for (const row of result.customers) seen.set(row.id, row);
    last = result.lastPage;
    page++;
  } while (page <= last && page <= USERNAME_SCAN_PAGES);
  const all = [...seen.values()];
  const exact = all.filter((row) => row.username.trim().toLowerCase() === term);
  const partial = exact.length ? exact : all.filter((row) => row.username.toLowerCase().includes(term));
  return { customers: partial.length ? partial : byCustomerName(all, username), scanned: all.length, all };
}

export const sigmaServerChange = {
  /** Username searches fall back to a local scan when the panel filter returns an empty first page. */
  customers: async (origin: string, token: string, page: number, username: string, serverId: string) => {
    const result = await filteredCustomers(origin, token, page, username, serverId);
    if (!username.trim() || page !== 1 || panelFiltered(result.customers, username)) return result;
    const scan = await scanByUsername(origin, token, username, serverId);
    return scan.customers.length || !result.customers.length ? { customers: scan.customers, lastPage: 1 } : result;
  },
  move: async (origin: string, token: string, customer: X3Customer, serverId: string, packageId: string, servers: X3Server[]) => {
    if (!canMoveCustomer(customer, serverId, packageId, servers)) throw new Error("Este cliente não tem outro destino disponível.");
    const reply = object.parse(await callRaw(origin, `/customers/${identifier.parse(customer.id)}/server-migration`, token,
      { server_id: identifier.parse(serverId), package_id: identifier.parse(packageId) }, "PUT"));
    if (reply["success"] === false || reply["ok"] === false || reply["error"]) throw new Error("O painel recusou a troca.");
    return { url: findM3u(reply) };
  },
  playlist: async (origin: string, token: string, customerId: string) =>
    findM3u(await callRaw(origin, `/customers/${identifier.parse(customerId)}`, token)),
};

/** One contact-only write after exact, fully paginated destination identification. */
export async function syncSigmaMigrationContact(origin: string, token: string, username: string, serverId: string, contact: { name: string; whatsapp: string }, authorize: () => Promise<string>) {
  const matches = new Map<string, X3Customer>();
  let page = 1, pages = 1;
  do {
    const result = await sigmaServerChange.customers(origin, token, page, username, "");
    pages = result.lastPage;
    for (const row of result.customers) if (row.username === username && (!row.serverId || row.serverId === serverId)) matches.set(row.id, row);
    page++;
  } while (page <= pages);
  const customer = matches.size === 1 ? [...matches.values()][0] : undefined;
  if (!customer) throw new Error("Cliente de destino não identificado com segurança para enviar nome e telefone.");
  const path = `/customers/${identifier.parse(customer.id)}`;
  const reply = object.parse(await callRaw(origin, path, token));
  const raw = object.parse(reply["data"] ?? reply);
  if (text(raw["id"]) !== customer.id || text(raw["username"]) !== username) throw new Error("O cadastro retornado não corresponde ao cliente migrado.");
  const change = {
    ...(contact.name.trim() ? { name: contact.name.trim() } : {}),
    ...(contact.whatsapp.trim() ? { whatsapp: contact.whatsapp.replace(/[^\d+]/g, "") } : {}),
  };
  if (!Object.keys(change).length) return;
  if (await authorize() !== origin) throw new Error("A conexão de destino mudou; contato não enviado.");
  const saved = object.parse(await callRaw(origin, path, token, x3EditBody(raw, change), "PUT"));
  if (saved["success"] === false || saved["ok"] === false || saved["error"]) throw new Error("O painel recusou a atualização do contato.");
  const readback = object.parse(await callRaw(origin, path, token));
  const after = object.parse(readback["data"] ?? readback);
  if ((change.name && after["name"] !== change.name) || (change.whatsapp && text(after["whatsapp"]).replace(/[^\d+]/g, "") !== change.whatsapp))
    throw new Error("O painel não confirmou o nome e telefone enviados. Confira o cadastro no destino.");
}

/** Only repeat read-only lookups while the panel publishes the completed import. */
export async function readSigmaMigratedPlaylist(origin: string, token: string, username: string, serverId: string, reply?: unknown): Promise<string | null> {
  const direct = findM3u(reply);
  if (direct) {
    try { if (new URL(direct).searchParams.get("username") === username) return direct; } catch { /* require an exact link identity */ }
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500));
    // No server filter: some Sigma accounts omit server_id or publish it later.
    const result = await sigmaServerChange.customers(origin, token, 1, username, "");
    const matches = result.customers.filter((row) => row.username === username && (!row.serverId || row.serverId === serverId));
    const customer = matches.length === 1 ? matches[0] : undefined;
    if (!customer) continue;
    if (customer.url) return customer.url;
    const url = await sigmaServerChange.playlist(origin, token, customer.id);
    if (url) return url;
  }
  return null;
}

export async function loginSigma(origin: string, username: string, password: string): Promise<SigmaSession> {
  const login = { username: username.trim(), password, "cap-token": "" };
  let reply: Record<string, unknown>;
  try { reply = object.parse(await callRaw(origin, "/auth/login", undefined, login, "POST", true)); }
  catch (error) {
    if (error instanceof Error && /navegador não conseguiu/.test(error.message))
      throw new Error("A ponte de login Sigma não respondeu. Confira se o computador da ponte e o túnel estão ligados.");
    throw error;
  }
  const nested = object.safeParse(reply["data"]);
  const token = reply["token"] ?? (nested.success ? nested.data["token"] : undefined);
  if (typeof token !== "string" || !token.trim() || /[\r\n]/.test(token))
    throw new Error("Login não confirmado pelo Sigma. O servidor pode exigir verificação de segurança.");
  const account = await readSigmaAccount(origin, token);
  // The relay may reuse a cached panel session; never accept a session belonging to another account.
  if (account.username && account.username.toLowerCase() !== login.username.toLowerCase())
    throw new Error("A ponte devolveu a sessão de outra conta do painel. A conexão não foi salva.");
  return { token, balance: account.balance };
}

/** Validate a manually supplied session without sending it to the shared relay. */
export async function connectSigmaWithToken(origin: string, input: string): Promise<SigmaSession> {
  const token = input.trim();
  if (!token || token.length > 16000 || /\s/.test(token))
    throw new Error("Cole apenas o token da sessão, sem aspas, espaços ou o prefixo Bearer.");
  const account = await readSigmaAccount(origin, token);
  if (!account.username) throw new Error("O Sigma não confirmou o usuário desta sessão.");
  return { token, balance: account.balance, username: account.username };
}

export async function readSigmaAccount(origin: string, token: string): Promise<{ username: string; balance: string }> {
  const me = await call(origin, "/auth/me", token);
  const inner = object.safeParse(me["data"]);
  const profile = object.safeParse(me["user"] ?? (inner.success ? inner.data["user"] ?? inner.data : me));
  if (!profile.success || !(profile.data["id"] || profile.data["username"] || profile.data["email"]))
    throw new Error("O Sigma não confirmou a conta conectada.");
  return { username: text(profile.data["username"]), balance: text(profile.data["credits"]) };
}

export async function readSigma(origin: string, token: string, page: number, search: string, mode: "username" | "name" = "username"): Promise<SigmaDirectory> {
  const input = panelPageInput.parse({ page, search });
  if (mode === "name" && search.trim()) {
    const matches: PanelCustomer[] = [];
    let next = 1, pages = 1;
    const term = search.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    do {
      const result = await readSigma(origin, token, next, "");
      pages = result.pages;
      matches.push(...result.customers.filter((customer) => (customer.name ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").includes(term)));
      next++;
    } while (next <= pages);
    return { customers: matches.slice((page - 1) * PANEL_PAGE_SIZE, page * PANEL_PAGE_SIZE), total: matches.length, page, pages: Math.max(1, Math.ceil(matches.length / PANEL_PAGE_SIZE)) };
  }
  const directory = await readSigmaPage(origin, token, input.page, input.search);
  if (!input.search.trim() || input.page !== 1 || panelFiltered(directory.customers, input.search)) return directory;
  // Some panels' username filter returns nothing for existing customers: scan unfiltered pages (read-only) and match locally.
  const term = input.search.trim().toLowerCase();
  const all: PanelCustomer[] = [];
  let next = 1, pages = 1;
  do {
    const result = await readSigmaPage(origin, token, next, "");
    pages = result.pages; all.push(...result.customers); next++;
  } while (next <= pages && next <= USERNAME_SCAN_PAGES);
  const exact = all.filter((row) => row.username.trim().toLowerCase() === term);
  const partial = exact.length ? exact : all.filter((row) => row.username.toLowerCase().includes(term));
  const found = partial.length ? partial : byCustomerName(all, input.search);
  if (!found.length && directory.customers.length) return directory;
  return { customers: found.slice(0, PANEL_PAGE_SIZE), total: found.length, page: 1, pages: 1 };
}

async function readSigmaPage(origin: string, token: string, page: number, search: string): Promise<SigmaDirectory> {
  const input = { page, search };
  const params = new URLSearchParams({ page: String(input.page), perPage: String(PANEL_PAGE_SIZE), username: input.search, serverId: "" });
  const reply = await call(origin, `/customers?${params}`, token);
  const inner = object.safeParse(reply["data"]);
  const container = inner.success ? inner.data : reply;
  const rows = Array.isArray(reply["data"]) ? reply["data"] : container["data"];
  if (!Array.isArray(rows)) throw new Error("O Sigma não retornou uma lista de clientes válida.");
  const meta = object.safeParse(container["meta"] ?? reply["meta"]);
  const pagination = meta.success ? meta.data : container;
  const total = Number(pagination["total"]);
  const pages = Number(pagination["last_page"] ?? pagination["lastPage"]);
  if (!Number.isFinite(total) || total < 0 || !Number.isInteger(pages) || pages < 1)
    throw new Error("O Sigma não confirmou a paginação dos clientes.");
  return {
    page: input.page, total, pages,
    customers: rows.map((row) => {
      const customer = object.parse(row);
      const name = panelCustomerName(customer);
      return { id: text(customer["id"]), username: text(customer["username"]), expires: text(customer["expiry_date"] ?? customer["expiry"] ?? customer["expires_at"] ?? customer["exp_date"]), screens: text(customer["connections"] ?? customer["max_connections"]), status: text(customer["status"]), ...(name ? { name } : {}) };
    }).filter((customer) => customer["id"]),
  };
}
/** Trial generator: read trial packages, then one POST /customers (never retried; a repeat would create another test). */
export const sigmaTrial = {
  servers: async (origin: string, token: string) => parseTrialServers(await callRaw(origin, "/servers", token)),
  create: async (origin: string, token: string, input: z.input<typeof trialRequest>) => {
    const body = trialRequest.parse(input);
    const clean: Record<string, unknown> = { server_id: body.server_id, package_id: body.package_id, connections: body.connections };
    if (body.trial_hours) clean["trial_hours"] = body.trial_hours;
    if (body.name) clean["name"] = body.name;
    if (body.whatsapp?.replace(/\D/g, "")) clean["whatsapp"] = body.whatsapp.replace(/[^\d+]/g, "");
    return parseTrialResult(await callRaw(origin, "/customers", token, clean));
  },
  /** Read-only: the panel's filled per-server message (partner apps). Empty when unavailable. */
  playlistText: async (origin: string, token: string, customerId: string) => {
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(customerId)) return "";
    try { return pickPlaylistTemplate(await callRaw(origin, `/customers/${customerId}/playlist`, token)); } catch { return ""; }
  },
};

/** Renewal: reads plus a cost preview; the paid POST /renew runs once after explicit confirmation and is never retried. */
export type RenewSearch = { customers: X3Customer[]; scanned: number; total: number };
export const sigmaRenew = {
  /** Read-only lookup: the panel's username filter first, then the shared local scan. */
  find: async (origin: string, token: string, username: string): Promise<RenewSearch> => {
    const filtered = await filteredCustomers(origin, token, 1, username.trim(), "");
    if (panelFiltered(filtered.customers, username)) return { customers: filtered.customers, scanned: filtered.customers.length, total: filtered.customers.length };
    const scan = await scanByUsername(origin, token, username, "");
    if (!scan.customers.length && filtered.customers.length) return { customers: filtered.customers, scanned: scan.scanned, total: scan.scanned };
    return { customers: scan.customers, scanned: scan.scanned, total: scan.scanned };
  },
  /** Read-only: first page of the panel's customers, shown as soon as a panel is picked. */
  recent: async (origin: string, token: string) => (await filteredCustomers(origin, token, 1, "", "")).customers,
  customer: async (origin: string, token: string, customerId: string) =>
    parseRenewCustomer(await callRaw(origin, `/customers/${identifier.parse(customerId)}`, token)),
  packages: async (origin: string, token: string, serverId: string) => parseRenewPackages(await callRaw(origin, "/servers", token), serverId),
  quote: async (origin: string, token: string, input: { customerId: string; package_id: string; connections: number }) => {
    const b = renewRequest.parse(input);
    return parseRenewQuote(await callRaw(origin, `/customers/${b.customerId}/calculate-renew-credits`, token, { package_id: b.package_id, connections: b.connections }));
  },
  renew: async (origin: string, token: string, input: { customerId: string; package_id: string; connections: number }) => {
    const b = renewRequest.parse(input);
    return parseRenewResult(await callRaw(origin, `/customers/${b.customerId}/renew`, token,
      { package_id: b.package_id, connections: b.connections, reference: "", create_manual_customer_order: false, manual_payment_total: null }), b.customerId);
  },
};

import { z } from "zod";
import { PANEL_PAGE_SIZE, type PanelCustomer } from "./panels";
import { parseWarezPackages, parseWarezTrial, WAREZ_DEFAULT_KRATOR, WAREZ_DEFAULT_P2P } from "./panel-trial";

const api = "https://mcapi.knewcms.com:2087";
export const WAREZ_M3U_HOST = "http://jdwd121.top";
const scalar = z.union([z.string(), z.number(), z.null()]).optional().transform((v) => (v == null ? "" : String(v)));
const loginSchema = z.object({ auth: z.literal(true), token: z.string().min(10), user: z.object({ username: scalar, credits: z.union([z.number(), z.string()]) }).passthrough() });
const linesSchema = z.object({
  items: z.array(z.object({ id: scalar, username: scalar, password: scalar, notes: scalar, exp_date: scalar, max_connections: scalar, status: scalar }).passthrough()),
  total: z.coerce.number().int().nonnegative(),
  pagesQuantity: z.coerce.number().int().nonnegative().optional(),
});

async function request(path: string, init: RequestInit, stage: "login" | "lines" | "account" | "trial") {
  let response: Response;
  try {
    // Workers reject redirect: "error"; refuse redirects explicitly below.
    response = await fetch(`${api}${path}`, { ...init, redirect: "manual", signal: AbortSignal.timeout(20000) });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("Warez request failed", { stage, category: timeout ? "timeout" : "transport" });
    throw new Error(timeout ? "A Warez demorou demais para responder." : "Não foi possível estabelecer comunicação com a Warez.");
  }
  if (response.status >= 300 && response.status < 400) throw new Error("A Warez redirecionou a solicitação. A operação não foi confirmada.");
  if (stage === "login" && response.status === 400) throw new Error("Usuário ou senha incorretos na Warez.");
  if (response.status === 401 || response.status === 403) throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente.");
  if (response.status === 429) throw new Error("A Warez limitou as solicitações (HTTP 429). Aguarde antes de tentar novamente.");
  if (!response.ok) throw new Error(`A Warez respondeu com uma falha (HTTP ${response.status}).`);
  return response;
}

/** Login returns a short-lived Bearer token; only the token is stored (encrypted) as the session. */
export async function loginWarez(username: string, password: string) {
  const response = await request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ username, password, twoFacToken: "" }) }, "login");
  const parsed = loginSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("A Warez não confirmou o login.");
  return parsed.data.token;
}

async function allLines(token: string) {
  const items: z.infer<typeof linesSchema>["items"] = [];
  for (let page = 1; page <= 200; page++) {
    const response = await request(`/lines?page=${page}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }, "lines");
    const parsed = linesSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente.");
    items.push(...parsed.data.items);
    if (!parsed.data.items.length || items.length >= parsed.data.total || page >= (parsed.data.pagesQuantity ?? 1)) return { items, total: parsed.data.total };
  }
  return { items, total: items.length };
}

export function warezCustomer(row: z.infer<typeof linesSchema>["items"][number]): PanelCustomer {
  const url = row.username && row.password
    ? `${WAREZ_M3U_HOST}/get.php?${new URLSearchParams({ username: row.username, password: row.password, type: "m3u_plus", output: "m3u8" })}`
    : undefined;
  const name = row.notes.trim();
  return { id: row.id, username: row.username, expires: row.exp_date, screens: row.max_connections, status: row.status, ...(name ? { name } : {}), ...(url ? { url } : {}) };
}

const accountSchema = z.object({ username: scalar, credits: z.union([z.number(), z.string()]) }).passthrough();
/** Live balance from the authenticated logged-user endpoint plus the customer count. */
export async function readWarezAccount(token: string) {
  const response = await request("/users/logged", { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }, "account");
  const parsed = accountSchema.safeParse(await response.json().catch(() => null));
  const credits = parsed.success ? Number(parsed.data.credits) : NaN;
  if (!parsed.success || !Number.isFinite(credits)) throw new Error("Não foi possível ler os créditos na Warez.");
  const { total } = await allLines(token);
  return { total, balance: (Math.floor(credits * 100) / 100).toFixed(2), ...(parsed.data.username ? { username: parsed.data.username } : {}) };
}

export async function readWarez(token: string, page: number, search: string) {
  const { items } = await allLines(token);
  const term = search.trim().toLowerCase();
  const filtered = term ? items.filter((row) => [row.username, row.notes].some((v) => v.toLowerCase().includes(term))) : items;
  const start = (page - 1) * PANEL_PAGE_SIZE;
  return { customers: filtered.slice(start, start + PANEL_PAGE_SIZE).map(warezCustomer), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / PANEL_PAGE_SIZE)) };
}

export async function readWarezTrialPackages(token: string) {
  const response = await request("/iptv", { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }, "lines");
  const list = parseWarezPackages(await response.json().catch(() => null));
  if (!list.length) throw new Error("A Warez não devolveu pacotes de teste.");
  return list;
}

const digits = () => String(1000000 + Math.floor(Math.random() * 9000000));
/** One POST, never retried: an uncertain reply may already have created the line. */
export async function createWarezTrialLine(token: string, packageId: string, hours: number, notes: string) {
  const response = await request("/lines/test", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ notes, package_p2p: WAREZ_DEFAULT_P2P, package_iptv: packageId, krator_package: WAREZ_DEFAULT_KRATOR, password: digits(), testDuration: hours, username: digits() }),
  }, "trial");
  return parseWarezTrial(await response.json().catch(() => null), WAREZ_M3U_HOST);
}

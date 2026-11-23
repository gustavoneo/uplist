import { z } from "zod";
import { PANEL_PAGE_SIZE, type PanelCustomer } from "./panels";
import { DEFAULT_OFFICE_BRIDGE_URL, officeBridgeLoginUrl } from "./office-bridge";
import { parseKofficeTrial } from "./panel-trial";

// All Office/Koffice panels (each on its own domain) share this API.
const api = "https://gesapioffice.com/api";
// Confirmed M3U DNS per panel address; unknown panels get no guessed link.
export const KOFFICE_M3U_HOSTS: Record<string, string> = { "https://searchdefense.top": "http://nanoignite.click" };
const scalar = z.union([z.string(), z.number(), z.null()]).optional().transform((v) => (v == null ? "" : String(v)));
const loginSchema = z.object({ access_token: z.string().min(10), crypt_pass: z.string().min(1), username: scalar }).passthrough();
export const kofficeSessionSchema = z.object({ token: z.string().min(10), crypt: z.string().min(1), origin: z.string() });
const rowSchema = z.object({ id: scalar, username: scalar, password: scalar, nota: scalar, exp_date: scalar, max_connections: scalar, status: scalar }).passthrough();
type Row = z.infer<typeof rowSchema>;

async function request(origin: string, path: string, init: RequestInit, stage: "login" | "lines" | "account" | "trial", bridgeUrl?: string) {
  if (typeof window === "undefined") throw new Error("A conexão Office deve ser feita pelo navegador.");
  if (stage === "login" && !bridgeUrl) throw new Error("A URL da ponte Office não foi configurada pelo Master.");
  const url = stage === "login" && bridgeUrl ? officeBridgeLoginUrl(bridgeUrl) : stage === "trial" ? `${DEFAULT_OFFICE_BRIDGE_URL}/api/trial` : `${api}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Accept: "application/json, text/plain, */*", ...init.headers },
      mode: "cors",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("Koffice request failed", { stage, category: timeout ? "timeout" : "transport" });
    throw new Error(timeout ? "O painel Office demorou demais para responder." : stage === "login" ? "A ponte de login do Office não respondeu. Confira se o computador da ponte está ligado." : "O navegador não conseguiu acessar o painel Office. A rede ou a permissão de acesso entre sites pode impedir a conexão.");
  }
  if (response.status >= 300 && response.status < 400) throw new Error("O painel Office redirecionou a solicitação. A operação não foi confirmada.");
  if (stage === "login" && (response.status === 400 || response.status === 422)) throw new Error("Usuário ou senha incorretos no painel Office.");
  if (response.status === 401 || response.status === 403) throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente.");
  if (response.status === 404) { console.error("Koffice 404", { stage }); throw new Error("O painel Office recusou a conexão deste navegador (HTTP 404). Confira o acesso ao painel e tente novamente."); }
  if (response.status === 429) throw new Error("O painel Office limitou as solicitações (HTTP 429). Aguarde antes de tentar novamente.");
  if (!response.ok) {
    // Provider uses HTTP 500 for credential rejection as well as internal failures.
    // Never echo arbitrary response bodies: they may contain sensitive values.
    const body: unknown = await response.clone().json().catch(() => null);
    const message = typeof body === "string" ? body : body && typeof body === "object"
      ? Object.values(body).filter((value): value is string => typeof value === "string").join(" ") : "";
    const normalized = message.normalize("NFD").replace(/\p{Diacritic}/gu, "");
    if (stage === "login" && /credencia(?:s|is)\s+nao\s+encontradas/i.test(normalized))
      throw new Error("O Office recusou este login: credenciais não encontradas (HTTP 500). Se os mesmos dados funcionam no painel oficial, a causa da diferença de acesso ainda precisa ser confirmada; a conexão não foi salva.");
    const step = stage === "login" ? "no login" : stage === "account" ? "na consulta de saldo" : stage === "trial" ? "ao gerar o teste (feche o painel oficial em outras abas e confira se a ponte está ligada)" : "na consulta de clientes";
    throw new Error(`O painel Office respondeu com uma falha ${step} (HTTP ${response.status}).`);
  }
  return response;
}

/** Browser-only provider calls; sessions are persisted encrypted through authenticated server functions. */
export async function loginKoffice(origin: string, username: string, password: string, bridgeUrl: string) {
  const response = await request(origin, "/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password, code: "", origin }) }, "login", bridgeUrl);
  const parsed = loginSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("O painel Office não confirmou o login. Se a conta usa código de verificação, ele ainda não é suportado.");
  return JSON.stringify({ token: parsed.data.access_token, crypt: parsed.data.crypt_pass, origin });
}
function open(session: string) {
  const parsed = kofficeSessionSchema.safeParse((() => { try { return JSON.parse(session); } catch { return null; } })());
  if (!parsed.success) throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente.");
  return parsed.data;
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function allRows(session: string) {
  const s = open(session);
  const response = await request(s.origin, `/users-iptv?${new URLSearchParams({ reg_password: s.crypt })}`, { headers: auth(s.token) }, "lines");
  const body: unknown = await response.json().catch(() => null);
  const list = Array.isArray(body) ? body : (body && typeof body === "object" && Array.isArray((body as { data?: unknown }).data) ? (body as { data: unknown[] }).data : null);
  const parsed = z.array(rowSchema).safeParse(list);
  if (!parsed.success) throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente.");
  return { rows: parsed.data, origin: s.origin };
}

export function kofficeCustomer(row: Row, origin: string): PanelCustomer {
  const host = KOFFICE_M3U_HOSTS[origin];
  const url = host && row.username && row.password
    ? `${host}/get.php?${new URLSearchParams({ username: row.username, password: row.password, type: "m3u_plus", output: "ts" })}`
    : undefined;
  const name = row.nota.trim();
  return { id: row.id, username: row.username, expires: row.exp_date, screens: row.max_connections, status: row.status, ...(name ? { name } : {}), ...(url ? { url } : {}) };
}

const dashSchema = z.object({ credits: z.union([z.number(), z.string()]), users_iptv: z.coerce.number().optional() }).passthrough();
export async function readKofficeAccount(session: string) {
  const s = open(session);
  const response = await request(s.origin, "/dash-reseller", { headers: auth(s.token) }, "account");
  const parsed = dashSchema.safeParse(await response.json().catch(() => null));
  const credits = parsed.success ? Number(parsed.data.credits) : NaN;
  if (!parsed.success || !Number.isFinite(credits)) throw new Error("Não foi possível ler os créditos no painel Office.");
  const { rows } = await allRows(session);
  return { total: rows.length, balance: (Math.floor(credits * 100) / 100).toFixed(2) };
}

export async function readKoffice(session: string, page: number, search: string) {
  const { rows, origin } = await allRows(session);
  const term = search.trim().toLowerCase();
  const filtered = term ? rows.filter((row) => [row.username, row.nota].some((v) => v.toLowerCase().includes(term))) : rows;
  const start = (page - 1) * PANEL_PAGE_SIZE;
  return { customers: filtered.slice(start, start + PANEL_PAGE_SIZE).map((r) => kofficeCustomer(r, origin)), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / PANEL_PAGE_SIZE)) };
}

/** Quick test (Office "Teste rápido"): one POST, never retried because the line may already exist. */
export async function createKofficeTrial(session: string, hours: number, note: string) {
  const s = open(session);
  const response = await request(s.origin, "/users-iptv", {
    method: "POST",
    // Office identifies the franchise by Origin, which browsers cannot set; the bridge injects it.
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: s.token, hours, note: note || "Usuário gerado em teste rapido", origin: s.origin }),
  }, "trial");
  return parseKofficeTrial(await response.json().catch(() => null));
}

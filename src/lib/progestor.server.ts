import { z } from "zod";
import { parseDocument } from "htmlparser2";
import { findOne, textContent } from "domutils";
import { PANEL_PAGE_SIZE, panelCustomerName, type PanelCustomer, type PanelMigrationCheck, type PanelMigrationResult } from "./panels";
import { findM3u } from "./x3";

const endpoint = "https://progestor.net/core/api.php";
export class ProgestorSessionExpiredError extends Error {}
const scalar = z.union([z.string(), z.number(), z.null()]).optional().transform((value) => value == null ? "" : String(value));
const directorySchema = z.object({ recordsFiltered: z.coerce.number().int().nonnegative(), data: z.array(z.object({ id: scalar, display_username: scalar, username: scalar, password: scalar, exp_date: scalar, max_connections: scalar, status: scalar }).passthrough()) });

async function request(url: string, init: RequestInit, stage: "login" | "customers" | "account" | "stats" | "mig_verificar" | "mig_importar" | "trial") {
  let response: Response;
  try {
    // Cloudflare Workers reject redirect: "error"; use "manual" and refuse any redirect below.
    response = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(20000) });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    // Never log the URL/query, request body, cookies or provider response: they may contain credentials.
    console.error("ProGestor request failed", { stage, category: timeout ? "timeout" : "transport" });
    throw new Error(timeout
      ? "O ProGestor demorou demais para responder. A conexão não foi confirmada."
      : "Não foi possível estabelecer comunicação com o ProGestor. A conexão não foi confirmada.");
  }
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    console.error("ProGestor request failed", { stage, category: "redirect", status: response.status });
    const location = response.headers.get("location") ?? "";
    if (stage !== "login" && /(?:^|\/)login(?:[/?#]|$)/i.test(location))
      throw new ProgestorSessionExpiredError("Sessão não aceita ou expirada. Conecte sua conta novamente.");
    throw new Error("O ProGestor redirecionou a solicitação para outro endereço. A conexão não foi confirmada.");
  }
  if (!response.ok) {
    console.error("ProGestor request failed", { stage, category: "http", status: response.status });
    if (response.status === 401 || response.status === 419)
      throw new ProgestorSessionExpiredError(`O ProGestor recusou o acesso ou a sessão (HTTP ${response.status}). Conecte sua conta novamente.`);
    if (response.status === 403)
      throw new Error("O ProGestor bloqueou o acesso do UpLIST (HTTP 403). A conexão não foi confirmada.");
    if (response.status === 429)
      throw new Error("O ProGestor limitou as solicitações (HTTP 429). Aguarde antes de tentar novamente.");
    throw new Error(`O ProGestor respondeu com uma falha (HTTP ${response.status}). A operação não foi confirmada.`);
  }
  return response;
}
const statsSchema = z.object({ result: z.literal("success"), iptv: z.object({ count: z.object({ all: z.number().int().nonnegative() }) }) });

/** Read only the provider's authenticated account header and dashboard counters. */
export async function readProgestorAccount(session: string) {
  const statsResponse = await request(`${endpoint}?action=getDashStats`, {
    headers: { Cookie: session, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
  }, "stats");
  const stats = statsSchema.safeParse(await statsResponse.json().catch(() => null));
  if (!stats.success) throw new ProgestorSessionExpiredError("Sessão não aceita ou expirada. Conecte sua conta novamente.");
  const dashboard = await request("https://progestor.net/dashboard", {
    headers: { Cookie: session, Accept: "text/html", "Cache-Control": "no-cache" },
  }, "account");
  const document = parseDocument(await dashboard.text());
  const wallet = findOne((node) => (node.attribs["class"] ?? "").split(/\s+/).includes("rk-wallet"), document.children);
  const user = findOne((node) => (node.attribs["class"] ?? "").split(/\s+/).includes("rk-user-txt"), document.children);
  const name = user && findOne((node) => node.name === "b", user.children);
  const balance = wallet ? textContent(wallet).trim().replace(/\s+/g, "").replace(",", ".") : "";
  if (!/^\d+(?:\.\d+)?$/.test(balance) || !Number.isFinite(Number(balance)))
    throw new Error("Não foi possível ler os créditos no ProGestor. Tente atualizar novamente.");
  const username = name ? textContent(name).trim() : "";
  return { total: stats.data.iptv.count.all, balance, ...(username ? { username } : {}) };
}
export async function readProgestor(session: string, page: number, search: string) {
  const params = new URLSearchParams({ action: "get_clients", draw: "1", start: String((page - 1) * PANEL_PAGE_SIZE), length: String(PANEL_PAGE_SIZE), "search[value]": search, "search[regex]": "false", "order[0][column]": "0", "order[0][dir]": "desc" });
  ["id", "display_username", "password", "email", "created_at", "exp_date", "reseller_name", "max_connections", "reseller_notes", "status", "action"].forEach((name, i) => {
    params.set(`columns[${i}][data]`, name);
    params.set(`columns[${i}][searchable]`, "true");
    params.set(`columns[${i}][orderable]`, "true");
  });
  const response = await request(`${endpoint}?${params}`, { headers: { Cookie: session, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } }, "customers");
  let parsed: z.infer<typeof directorySchema>;
  try { parsed = directorySchema.parse(await response.json()); }
  catch { throw new ProgestorSessionExpiredError("Sessão não aceita ou expirada. Conecte sua conta novamente."); }
  const customers: PanelCustomer[] = parsed.data.map((row) => {
    const username = row.display_username || row.username;
    // Match the provider's confirmed link popup; never invent missing customer credentials.
    const url = findM3u(row) || (username && row.password
      ? `http://hprodns.top:80/get.php?${new URLSearchParams({ username, password: row.password, type: "m3u_plus", output: "ts" })}`
      : undefined);
    const name = panelCustomerName(row);
    return { id: row.id, username, expires: row.exp_date, screens: row.max_connections, status: row.status, ...(name ? { name } : {}), ...(url ? { url } : {}) };
  });
  return { customers, total: parsed.recordsFiltered, page, pages: Math.max(1, Math.ceil(parsed.recordsFiltered / PANEL_PAGE_SIZE)) };
}
export async function loginProgestor(username: string, password: string, validate = true) {
  const response = await request(endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "X-Requested-With": "XMLHttpRequest" }, body: new URLSearchParams({ action: "login", username, password }) }, "login");
  const body = await response.clone().json().catch(() => null) as { success?: boolean } | null;
  if (body?.success !== true) throw new Error("Login não confirmado. Confira usuário e senha.");
  const cookies = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  const match = cookies.join(";").match(/(?:^|[;,]\s*)PHPSESSID=([a-zA-Z0-9,-]{8,128})(?:;|,|$)/);
  if (!match?.[1]) throw new Error("Login não confirmado. Confira usuário e senha.");
  const session = `PHPSESSID=${match[1]}`;
  if (validate) await readProgestor(session, 1, "");
  return session;
}
const migrationSchema = z.object({ ok: z.boolean(), msg: scalar, usuario: scalar, origem: scalar, telas: z.coerce.number().optional(), dias: z.coerce.number().optional(), custo: z.coerce.number().optional(), id: scalar, saldo: z.coerce.number().optional() }).passthrough();
async function migrationCall(session: string, action: "mig_verificar" | "mig_importar", url: string) {
  const response = await request(endpoint, { method: "POST", headers: { Cookie: session, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "X-Requested-With": "XMLHttpRequest" }, body: new URLSearchParams({ action, url }) }, action);
  let parsed: z.infer<typeof migrationSchema>;
  try { parsed = migrationSchema.parse(await response.json()); }
  catch { throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente."); }
  if (!parsed.ok) throw new Error(parsed.msg || "O ProGestor recusou esta lista.");
  return parsed;
}
export async function checkProgestorMigration(session: string, url: string): Promise<PanelMigrationCheck> {
  const r = await migrationCall(session, "mig_verificar", url);
  return { user: r.usuario, origin: r.origem, screens: r.telas ?? 0, days: r.dias ?? 0, cost: r.custo ?? 0, message: r.msg };
}
export async function importProgestorMigration(session: string, url: string): Promise<PanelMigrationResult> {
  const r = await migrationCall(session, "mig_importar", url);
  const newUrl = findM3u(r);
  return { id: r.id, user: r.usuario, cost: r.custo ?? 0, balance: r.saldo ?? 0, message: r.msg, ...(newUrl ? { url: newUrl } : {}) };
}

/** One-click ProGestor quick test (fixed 3h package). Never retried: the panel may already have created it. */
export async function createProgestorFastTrial(session: string) {
  const { parseProgestorTrial } = await import("./panel-trial");
  const headers = { Cookie: session, Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: "https://progestor.net/dashboard" };
  const created = await request(`${endpoint}?action=fast_test&type=iptv&result_cb=json`, { headers }, "trial");
  const raw = await created.text();
  let body: unknown = raw;
  try { body = JSON.parse(raw); } catch { /* texto/HTML */ }
  let first;
  try { first = parseProgestorTrial(body); } catch (e) {
    // Only shape, never values: the reply contains credentials.
    console.error("ProGestor trial reply unreadable", { type: typeof body, keys: body && typeof body === "object" ? Object.keys(body) : [], length: raw.length });
    throw e;
  }
  if (first.username || !first.clientId) return first;
  // Read-only follow-up for the filled message of the client just created.
  const msg = await request(`${endpoint}?action=fast_message&type=iptv&client_id=${encodeURIComponent(first.clientId)}`, { method: "POST", headers }, "trial");
  return parseProgestorTrial(await msg.json().catch(() => null));
}

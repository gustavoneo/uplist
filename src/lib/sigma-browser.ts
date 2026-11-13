import { panelCanTrySigma, panelPageInput, PANEL_PAGE_SIZE, type PanelCustomer } from "./panels";
import { z } from "zod";

const object = z.record(z.unknown());
const text = (value: unknown) => value == null ? "" : String(value);
export type SigmaSession = { token: string; balance: string };
export type SigmaDirectory = { customers: PanelCustomer[]; total: number; page: number; pages: number };

async function call(origin: string, path: string, token?: string, body?: Record<string, string>) {
  if (!panelCanTrySigma({ engine: "sigma", panel_url: origin }))
    throw new Error("Este endereço Sigma ainda não foi habilitado para tentativa de conexão.");
  let response: Response;
  try {
    response = await fetch(`${origin}/api${path}`, {
      method: body ? "POST" : "GET",
      mode: "cors",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error("O navegador não conseguiu acessar o painel. A proteção do servidor, a permissão de acesso entre sites ou a rede pode impedir o login; abrir o painel não transfere a sessão para o UpLIST.");
  }
  if (response.status === 401) throw new Error("Usuário, senha ou sessão não aceitos pelo painel.");
  if ([403, 419, 422].includes(response.status))
    throw new Error("O painel recusou a conexão ou exige uma verificação de segurança no próprio site. O UpLIST não realiza essa verificação automaticamente.");
  if (!response.ok) throw new Error("O painel não concluiu a solicitação. Tente novamente mais tarde.");
  try { return object.parse(await response.json()); }
  catch { throw new Error("O painel não retornou uma resposta de conexão válida."); }
}

export async function loginSigma(origin: string, username: string, password: string): Promise<SigmaSession> {
  const reply = await call(origin, "/auth/login", undefined, { username: username.trim(), password, "cap-token": "" });
  const nested = object.safeParse(reply["data"]);
  const token = reply["token"] ?? (nested.success ? nested.data["token"] : undefined);
  if (typeof token !== "string" || !token.trim() || /[\r\n]/.test(token))
    throw new Error("Login não confirmado pelo Sigma. O servidor pode exigir verificação de segurança.");
  const me = await call(origin, "/auth/me", token);
  const inner = object.safeParse(me["data"]);
  const profile = object.safeParse(me["user"] ?? (inner.success ? inner.data["user"] ?? inner.data : me));
  if (!profile.success || !(profile.data["id"] || profile.data["username"] || profile.data["email"]))
    throw new Error("O Sigma não confirmou a conta conectada.");
  return { token, balance: text(profile.data["credits"]) };
}

export async function readSigma(origin: string, token: string, page: number, search: string): Promise<SigmaDirectory> {
  const input = panelPageInput.parse({ page, search });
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
      return { id: text(customer["id"]), username: text(customer["username"]), expires: text(customer["expiry_date"] ?? customer["expiry"] ?? customer["expires_at"] ?? customer["exp_date"]), screens: text(customer["connections"] ?? customer["max_connections"]), status: text(customer["status"]) };
    }).filter((customer) => customer["id"]),
  };
}
import { z } from "zod";
import { PANEL_PAGE_SIZE, type PanelCustomer } from "./panels";

const endpoint = "https://progestor.net/core/api.php";
const scalar = z.union([z.string(), z.number(), z.null()]).optional().transform((value) => value == null ? "" : String(value));
const directorySchema = z.object({ recordsFiltered: z.coerce.number().int().nonnegative(), data: z.array(z.object({ id: scalar, display_username: scalar, username: scalar, exp_date: scalar, max_connections: scalar, status: scalar })) });

async function request(url: string, init: RequestInit) {
  try {
    const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error();
    return response;
  } catch { throw new Error("Não foi possível acessar o ProGestor. Tente novamente mais tarde."); }
}
export async function readProgestor(session: string, page: number, search: string) {
  const params = new URLSearchParams({ action: "get_clients", draw: "1", start: String((page - 1) * PANEL_PAGE_SIZE), length: String(PANEL_PAGE_SIZE), "search[value]": search, "search[regex]": "false", "order[0][column]": "0", "order[0][dir]": "desc" });
  ["id", "display_username", "password", "email", "created_at", "exp_date", "reseller_name", "max_connections", "reseller_notes", "status", "action"].forEach((name, i) => {
    params.set(`columns[${i}][data]`, name);
    params.set(`columns[${i}][searchable]`, "true");
    params.set(`columns[${i}][orderable]`, "true");
  });
  const response = await request(`${endpoint}?${params}`, { headers: { Cookie: session, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } });
  let parsed: z.infer<typeof directorySchema>;
  try { parsed = directorySchema.parse(await response.json()); }
  catch { throw new Error("Sessão não aceita ou expirada. Conecte sua conta novamente."); }
  const customers: PanelCustomer[] = parsed.data.map((row) => ({ id: row.id, username: row.display_username || row.username, expires: row.exp_date, screens: row.max_connections, status: row.status }));
  return { customers, total: parsed.recordsFiltered, page, pages: Math.max(1, Math.ceil(parsed.recordsFiltered / PANEL_PAGE_SIZE)) };
}
export async function loginProgestor(username: string, password: string) {
  const response = await request(endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "X-Requested-With": "XMLHttpRequest" }, body: new URLSearchParams({ action: "login", username, password }) });
  const cookies = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  const match = cookies.join(";").match(/(?:^|[;,]\s*)PHPSESSID=([a-zA-Z0-9,-]{8,128})(?:;|,|$)/);
  if (!match?.[1]) throw new Error("Login não confirmado. Confira usuário e senha.");
  const session = `PHPSESSID=${match[1]}`;
  await readProgestor(session, 1, "");
  return session;
}
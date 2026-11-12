import { extractExpiry, extractMessage, type RemotePlaylist } from "./portal-drivers";

const SESSION = "epic:";
type ObjectValue = Record<string, unknown>;
const object = (value: unknown): ObjectValue | null => value && typeof value === "object" && !Array.isArray(value) ? value as ObjectValue : null;
export interface EpicInput {
  action: "captcha" | "login" | "list" | "save" | "delete";
  key?: string | undefined;
  token?: string | undefined;
  playlist?: { id?: string | undefined; name: string; url: string; pin?: string | undefined } | undefined;
  playlistId?: string | undefined;
  pin?: string | undefined;
}
type Transport = (url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown }) => Promise<{ ok: boolean; status: number; body: unknown }>;

/** EPIC authenticates every request with the device key, not a bearer JWT. */
export async function epicPortal(host: string, data: EpicInput, mac: string, request: Transport) {
  const key = data.action === "login" ? data.key?.trim() : data.token?.startsWith(SESSION) ? data.token.slice(SESSION.length) : undefined;
  if (!key) return { ok: false as const, error: "Informe a Device Key ou conecte novamente." };
  const headers = { Origin: "https://epic-play.cc", Referer: "https://epic-play.cc/" };
  const credentials = { mac, deviceKey: key };
  const send = async (path: string, method = "GET", json?: unknown) => {
    const r = await request(`${host}/playlist/${path}`, { method, headers, ...(json !== undefined ? { json } : {}) });
    const body = object(r.body);
    if (!r.ok || body?.['success'] !== true) throw new Error(extractMessage(r.body) || `O EPIC PLAY não confirmou a operação (código ${r.status}).`);
    return body;
  };
  if (data.action === "login") {
    const body = await send("login", "POST", credentials);
    if (!object(body['data'])) return { ok: false as const, error: "O EPIC PLAY não devolveu os dados do aparelho." };
    return { ok: true as const, token: `${SESSION}${key}`, cookie: "", expires: extractExpiry(body) };
  }
  if (data.action === "list") {
    const playlists: RemotePlaylist[] = [];
    for (let page = 0; page < 100; page++) {
      const query = new URLSearchParams({ ...credentials, page: String(page), size: "10" });
      const body = await send(`all-v2?${query}`);
      const result = object(body['data']);
      if (!result || !Array.isArray(result['content'])) throw new Error("O EPIC PLAY devolveu uma lista em formato desconhecido.");
      for (const item of result['content']) {
        const p = object(item);
        if (!p || p['id'] == null) throw new Error("O EPIC PLAY devolveu uma playlist sem identificação.");
        playlists.push({ id: String(p['id']), name: String(p['name'] ?? p['playlistName'] ?? "Sem nome"), url: String(p['url'] ?? p['playlistUrl'] ?? ""), protected: p['definePin'] === true || p['usePin'] === true });
      }
      const total = object(result['page'])?.['totalPages'];
      if ((typeof total === "number" && page + 1 >= total) || (total == null && result['content'].length < 10)) return { ok: true as const, playlists };
    }
    throw new Error("O EPIC PLAY excedeu o limite de páginas; nenhuma lista parcial foi carregada.");
  }
  if (data.action === "save") {
    const p = data.playlist;
    if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
    await send(p['id'] ? "update-playlist" : "add-playlist", p['id'] ? "PUT" : "POST", {
      ...credentials, ...(p['id'] ? { id: /^\d+$/.test(p['id']) ? Number(p['id']) : p['id'] } : {}),
      playlistName: p['name'].trim(), playlistUrl: p['url'].trim(), definePin: !!p.pin,
      ...(p.pin ? { pin: p.pin, confirmPin: p.pin, ...(p['id'] ? { alterPin: data.pin ?? p.pin } : {}) } : {}),
    });
    return { ok: true as const };
  }
  if (data.action === "delete") {
    if (!data.playlistId) return { ok: false as const, error: "Identificação da playlist ausente." };
    await send("delete-playlist", "DELETE", { ...credentials, id: /^\d+$/.test(data.playlistId) ? Number(data.playlistId) : data.playlistId, ...(data.pin ? { alterPin: data.pin } : {}) });
    return { ok: true as const };
  }
  return { ok: false as const, error: "Ação não suportada." };
}
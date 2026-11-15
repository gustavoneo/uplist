import type { PortalInput, PortalResult } from "./portal.functions";
import { extractExpiry, extractMessage, extractPlaylists, friendlyPortalError } from "./portal-drivers";

const HOST = "https://vuplayer.pro";
type Reply = { ok: boolean; status: number; body: unknown; cookies: string[] };
type Request = (url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown; urlencoded?: Record<string, string>; manual?: boolean }) => Promise<Reply>;
const object = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : undefined;

/** Cookie-based official device API, with read-only device/playlist preflight and no write replay. */
export async function vuPlayerPortal(data: PortalInput, mac: string, request: Request): Promise<PortalResult> {
  const send = (path: string, token = data.token ?? "", form?: Record<string, string>) => request(`${HOST}${path}`, {
    method: "POST", manual: true,
    headers: { Origin: HOST, Referer: `${HOST}/pt-BR/${path === "/login" ? "login" : "playlists?type=list"}`, ...(token ? { Cookie: token } : {}) },
    ...(form ? { urlencoded: form } : { json: {} }),
  });
  const accepted = (r: Reply) => r.ok && object(r.body)?.["success"] === true;
  const failure = (r: Reply, fallback: string): PortalResult => ({ ok: false, error: friendlyPortalError(extractMessage(r.body) ?? fallback) });
  const read = async (token = data.token ?? "") => {
    const r = await send("/get-device-detail", token);
    const b = object(r.body);
    const device = object(b?.["device"]);
    if (!accepted(r) || typeof device?.["mac_address"] !== "string" || device["mac_address"].toLowerCase() !== mac.toLowerCase() || !Array.isArray(b?.["playlists"])) return null;
    return { body: b, playlists: b["playlists"] as unknown[], expires: extractExpiry(device) };
  };
  if (data.action === "login") {
    if (!data.key?.trim()) return { ok: false, error: "Informe a Device Key do aparelho." };
    const r = await send("/login", "", { mac_address: mac, device_key: data.key.trim() });
    const token = r.cookies.join("; ");
    if (!accepted(r) || !token) return failure(r, "MAC ou Device Key inválidos.");
    const detail = await read(token);
    return detail ? { ok: true, token, cookie: token, expires: detail.expires } : { ok: false, error: "O portal não confirmou o aparelho desta sessão. Conecte novamente." };
  }
  if (!["list", "save", "delete"].includes(data.action)) return { ok: false, error: "Ação não suportada." };
  const detail = await read();
  if (!detail) return { ok: false, error: "O portal não confirmou o aparelho desta sessão. Conecte novamente." };
  if (data.action === "list") return { ok: true, playlists: extractPlaylists(detail.body), expires: detail.expires };
  const id = data.action === "save" ? data.playlist?.id : data.playlistId;
  if (data.action === "delete" && !id) return { ok: false, error: "Identificador da playlist ausente." };
  if (id) {
    const current = detail.playlists.map(object).find(p => p?.["_id"] === id);
    if (!current) return { ok: false, error: "Playlist não encontrada neste aparelho." };
    if ([true, 1, "1"].includes(current["is_protected"] as boolean | number | string) && (!data.pin || String(current["pin"]) !== data.pin)) return { ok: false, error: "PIN inválido." };
  }
  if (data.action === "delete") {
    const r = await send("/delete-playlist", undefined, { playlist_id: id ?? "" });
    return accepted(r) ? { ok: true } : failure(r, "Não foi possível excluir a playlist.");
  }
  const p = data.playlist;
  if (!p) return { ok: false, error: "Dados da playlist ausentes." };
  const r = await send("/save-playlist", undefined, {
    playlist_id: p.id || "-1", playlist_name: p.name.trim(), playlist_url: p.url.trim(), protect: p.pin ? "1" : "0", pin: p.pin ?? "",
    playlist_type: "general", user_name: "", password: "", is_use_device_id: "0",
  });
  return accepted(r) ? { ok: true } : failure(r, "Não foi possível salvar a playlist.");
}
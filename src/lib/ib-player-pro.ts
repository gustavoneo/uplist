import { extractExpiry, extractMessage, extractPlaylists, extractToken } from "./portal-drivers";
import type { EpicInput } from "./epic-portal";

type Transport = (url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown; manual?: boolean }) => Promise<{ ok: boolean; status: number; body: unknown }>;
const mark = (s: string) => s.length >= 6 ? `${s.slice(0, 3)}iBo${s.slice(3, -3)}PrO${s.slice(-3)}` : s.length >= 3 ? `${s.slice(0, 3)}iBo${s.slice(3)}` : `${s}PrO`;
const encodeMac = (s: string) => mark(btoa(mark(s)));

/** Fresh request checks reproduced from the official public portal, never captured headers. */
export function ibPlayerHeaders(mac: string, password: string, timestamp = Date.now()) {
  const time = String(timestamp);
  const digits = [...time].reverse().filter(d => d > "0").slice(0, 3).map(Number);
  const [a, b, c] = digits;
  if (a === undefined || b === undefined || c === undefined) throw new Error("Horário inválido para conectar.");
  const encode = (value: string) => {
    const bytes = new TextEncoder().encode(encodeMac(value + time));
    const shifted = bytes.map((byte, index) => byte + (Math.pow(a, b) + Math.pow(b + index, 3) + (a + b) * (c + index)) % 5);
    return btoa(new TextDecoder().decode(shifted) + time);
  };
  return {
    "X-Gc-Token": encode(`${mac}${timestamp}${2 * timestamp}`),
    "x-hash": encode(`${mac}___${password}`),
    "x-hash-2": encode(`${mac}___${password}__${timestamp}`),
    "x-token": encode(`${mac}${timestamp}`),
    "x-token-2": encode(mac),
    "x-token-3": encodeMac(mac),
  };
}

export async function ibPlayerPortal(data: EpicInput, mac: string, request: Transport) {
  if (data.action === "captcha") return { ok: false as const, error: "Este aplicativo não usa código de verificação." };
  const key = data.key?.trim();
  if (data.action === "login" && !key) return { ok: false as const, error: "Informe a Device Key." };
  // Playlist calls use a fresh random value, as the official portal does after login.
  const salt = key || Array.from(crypto.getRandomValues(new Uint8Array(6)), v => "abcdefghijklmnopqrstuvwxyz0123456789"[v % 36]).join("");
  const headers = { ...ibPlayerHeaders(mac, salt), Origin: "https://iboproapp.com", Referer: "https://iboproapp.com/", ...(data.token ? { Authorization: `Bearer ${data.token}` } : {}) };
  const send = async (method: string, json?: unknown) => {
    const r = await request(`https://api.iboproapp.com${data.action === "login" ? "/auth/login" : "/playlistw"}`, { method, headers, manual: true, ...(json !== undefined ? { json } : {}) });
    const b = r.body && typeof r.body === "object" ? r.body as Record<string, unknown> : null;
    if (!r.ok || r.status >= 300 || b?.["status"] === false || b?.["success"] === false || b?.["error"] === true)
      throw new Error(extractMessage(r.body) || `O IB PLAYER PRO não confirmou a operação (código ${r.status}).`);
    return r.body;
  };
  if (data.action === "login") {
    const body = await send("POST", { mac, password: key });
    const token = extractToken(body);
    if (!token) return { ok: false as const, error: "O aplicativo não devolveu o acesso." };
    return { ok: true as const, token, cookie: "", expires: extractExpiry(body) };
  }
  if (data.action === "list") {
    const body = await send("GET");
    if (!Array.isArray(body)) return { ok: false as const, error: "O aplicativo devolveu uma lista em formato desconhecido." };
    return { ok: true as const, playlists: extractPlaylists(body), expires: extractExpiry(body) };
  }
  if (data.action === "save") {
    const p = data.playlist;
    if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
    await send("POST", { mac_address: mac, playlist_name: p.name.trim(), playlist_url: p.url.trim(), playlist_id: p.id ?? null, playlist_type: "URL", playlist_host: "", playlist_username: "", playlist_password: "", is_protected: !!p.pin, type: "URL", pin: p.pin ?? "" });
    return { ok: true as const };
  }
  if (!data.playlistId) return { ok: false as const, error: "Identificação da playlist ausente." };
  await send("DELETE", { mac_address: mac, playlist_id: data.playlistId });
  return { ok: true as const };
}
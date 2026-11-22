import { extractExpiry, extractPlaylists } from "./portal-drivers";

const HOST = "https://api.flixproplayer.com";
const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890";
const PATHS = {
  login: "6hfUGOe6WhVGR2rbp5DaygDdAq58NKCh",
  device: "J6fiNj1qwvmTAKnu5RTwo0RYjZAcJkOJ",
  save: "ZxpyVerTRPwCTyktXmyscYqFAkgU8y3V",
  delete: "4Vmy6j8549MFrSBnL5hFCCdxrzc8Pb8V",
};
type Obj = Record<string, unknown>;
const object = (value: unknown): Obj | null => value && typeof value === "object" && !Array.isArray(value) ? value as Obj : null;
type Input = {
  action: "captcha" | "login" | "list" | "save" | "delete";
  key?: string | undefined; token?: string | undefined; pin?: string | undefined;
  playlistId?: string | undefined;
  playlist?: { id?: string | undefined; name: string; url: string; pin?: string | undefined } | undefined;
};
type Transport = (url: string, init: { method: string; headers: Record<string, string>; urlencoded: Record<string, string>; manual: boolean }) => Promise<{ ok: boolean; status: number; body: unknown }>;

/** Portal obfuscation, not encryption: requests prepend offsets, responses append them. */
export function encodeFlixRequest(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const base = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
  const offset = Math.min(42, Math.floor(Math.random() * base.length));
  const noise = Array.from({ length: 20 }, () => ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length))).join("");
  return ALPHABET.charAt(offset) + ALPHABET.charAt(noise.length) + base.slice(0, offset) + noise + base.slice(offset);
}

export function decodeFlixResponse(value: unknown): Obj {
  const encoded = object(value)?.['data'];
  if (typeof encoded !== "string" || encoded.length < 4 || encoded.length > 2_000_000) throw new Error("Resposta inválida do FLIX PRO PLAYER.");
  const offset = ALPHABET.indexOf(encoded.charAt(encoded.length - 2));
  const length = ALPHABET.indexOf(encoded.charAt(encoded.length - 1));
  const body = encoded.slice(0, -2);
  if (offset < 0 || length < 0 || offset + length > body.length) throw new Error("Resposta inválida do FLIX PRO PLAYER.");
  try {
    const binary = atob(body.slice(0, offset) + body.slice(offset + length));
    const parsed = object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0)))));
    if (parsed) return parsed;
  } catch { /* Never expose encoded credentials or provider payloads. */ }
  throw new Error("Resposta inválida do FLIX PRO PLAYER.");
}

export async function flixProPortal(data: Input, mac: string, request: Transport) {
  if (data.action === "captcha") return { ok: false as const, error: "Este aplicativo não exige código de verificação." };
  const send = async (path: string, payload: unknown, token?: string) => {
    const res = await request(`${HOST}/${path}`, {
      method: "POST", manual: true,
      headers: { Origin: "https://flixproplayer.com", Referer: "https://flixproplayer.com/", ...(token ? { "X-Token-Alias": token } : {}) },
      urlencoded: { data: encodeFlixRequest(payload) },
    });
    if (!res.ok) throw new Error(res.status === 401 ? "Sessão expirada. Conecte novamente." : "O portal do FLIX PRO PLAYER não confirmou a operação.");
    const decoded = decodeFlixResponse(res.body);
    if (decoded['success'] !== true) throw new Error("O FLIX PRO PLAYER recusou a operação. Confira o MAC, Device Key e PIN.");
    return decoded;
  };
  let token = data.token;
  if (data.action === "login") {
    if (!data.key?.trim()) return { ok: false as const, error: "Informe a Device Key." };
    const login = await send(PATHS.login, { mac_address: mac, device_key: data.key.trim() });
    if (typeof login['token'] !== "string" || !login['token']) return { ok: false as const, error: "O portal não devolveu o acesso." };
    token = login['token'];
  }
  if (!token) return { ok: false as const, error: "Sessão expirada. Conecte novamente." };
  // Resolve the device from the provider session, never from a browser-supplied ID/JWT claim.
  const result = await send(PATHS.device, {}, token);
  const device = object(result['data']);
  if (!device || typeof device['mac_address'] !== "string" || device['mac_address'].toLowerCase() !== mac.toLowerCase()
    || typeof device['app_device_id'] !== "string" || !device['app_device_id'] || !Array.isArray(result['playlists'])) {
    return { ok: false as const, error: "O portal não confirmou o aparelho desta sessão. Conecte novamente." };
  }
  if (data.action === "login") return { ok: true as const, token, cookie: "", expires: extractExpiry(device) };
  if (data.action === "list") return { ok: true as const, playlists: extractPlaylists(result['playlists']), expires: extractExpiry(device) };
  const id = data.action === "delete" ? data.playlistId : data.playlist?.id;
  if (data.action === "delete" && !id) return { ok: false as const, error: "Identificador da playlist ausente." };
  if (id) {
    const selected = result['playlists'].map(object).find(p => p?.['_id'] === id);
    if (!selected) return { ok: false as const, error: "Esta playlist não pertence ao aparelho conectado." };
    // The official editor checks the existing PIN locally before submitting the edit.
    if (data.action === "save" && selected['pin'] && selected['pin'] !== data.pin) return { ok: false as const, error: "PIN inválido." };
  }
  const common = { device_id: device['app_device_id'], playlist_id: id ?? -1 };
  if (data.action === "delete") {
    await send(PATHS.delete, common, token);
    return { ok: true as const };
  }
  const p = data.playlist;
  if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
  await send(PATHS.save, { ...common, playlist_name: p.name.trim(), playlist_url: p.url.trim(), protect: p.pin ? 1 : 0, pin: p.pin ?? "", playlist_type: "general", user_name: "", password: "" }, token);
  return { ok: true as const };
}
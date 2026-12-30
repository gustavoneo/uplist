import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { epicPortal } from "@/lib/epic-portal";
import { automationPortal } from "@/lib/automation-portal";
import { flixProPortal } from "@/lib/flix-pro-portal";
import { ibPlayerPortal } from "@/lib/ib-player-pro";
import { iboSmartersPortal } from "@/lib/ibo-smarters";
import { vuPlayerPortal } from "@/lib/vu-player-pro";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "@/lib/feature-access";
import { capLoginFields, isValidDeviceIdentifier } from "@/lib/device-identifier";
import { extractExpiry, extractMessage, extractPlaylists, extractToken, friendlyPortalError, getDriver, parseAbeExpiry, parseAbeList, isUploadSession, macFor, UPLOAD_SESSION, type PortalDriver } from "@/lib/portal-drivers";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const input = z.object({
  appId: z.string().min(1).max(60),
  action: z.enum(["captcha", "login", "list", "save", "delete"]),
  mac: z.string().max(36),
  key: z.string().max(200).optional(),
  captcha: z.string().max(40).optional(),
  captchaToken: z.string().max(200).optional(),
  cookie: z.string().max(4000).optional(),
  token: z.string().max(4000).optional(),
  playlist: z.object({
    id: z.string().max(100).optional(),
    name: z.string().min(1).max(120),
    url: z.string().url().max(2000),
    pin: z.string().regex(/^\d{4}$/).optional(),
  }).optional(),
  playlistId: z.string().max(100).optional(),
  pin: z.string().max(10).optional(),
  includeList: z.boolean().optional(),
}).superRefine((data, ctx) => {
  if (!isValidDeviceIdentifier(data.appId, data.mac)) ctx.addIssue({ code: "custom", path: ["mac"], message: "MAC ou UUID inválido para este aplicativo." });
});
export type PortalInput = z.infer<typeof input>;
type Input = PortalInput;

interface Res { ok: boolean; status: number; body: unknown; cookies: string[]; location: string }

async function call(url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown; form?: FormData; urlencoded?: Record<string, string>; manual?: boolean }): Promise<Res> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  const headers: Record<string, string> = { "User-Agent": UA, Accept: "application/json, text/plain, */*", "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7", ...(init.headers ?? {}) };
  let body: BodyInit | null = null;
  if (init.form) body = init.form;
  else if (init.urlencoded) { body = new URLSearchParams(init.urlencoded).toString(); headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8"; }
  else if (init.json !== undefined) { body = JSON.stringify(init.json); headers["Content-Type"] = "application/json"; }
  try {
    const res = await fetch(url, { method: init.method ?? "GET", headers, body, signal: ctrl.signal, redirect: init.manual ? "manual" : "follow" });
    const text = await res.text();
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* keep text */ }
    const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0] ?? "").filter(Boolean);
    return { ok: res.ok, status: res.status, body: parsed, cookies, location: res.headers.get("location") ?? "" };
  } catch (e) {
    throw new Error(ctrl.signal.aborted ? "O portal não respondeu (tempo esgotado)." : `Portal inacessível: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** Some portals answer 200 with { error: true, message }. */
function failed(r: Res) {
  if (!r.ok) return true;
  const b = r.body as Record<string, unknown> | null;
  return !!b && typeof b === "object" && (b["error"] === true || b["success"] === false || b["status"] === "error");
}

function fail(r: Res, fallback: string) {
  if ([502, 503, 504, 520, 521, 522, 523, 524, 525, 526].includes(r.status))
    return { ok: false as const, error: "O portal do aplicativo está temporariamente indisponível. Tente novamente mais tarde." };
  if (typeof r.body === "string" && /^w\d+\.\d+\.[A-Za-z0-9]+$/.test(r.body.trim()))
    return { ok: false as const, error: `O portal bloqueou a conexão (proteção anti-robô, código ${r.status}). Tente novamente em instantes.` };
  const msg = extractMessage(r.body);
  return { ok: false as const, error: friendlyPortalError(msg && msg.length < 200 ? msg : `${fallback} (código ${r.status})`) };
}

// ---------- MKAS (9xTream) ----------
function mkasHeaders(mac: string, token?: string) {
  return {
    "x-hash": mac, "x-hash-2": mac, "x-token": mac, "x-token-2": mac, "x-token-3": mac,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function mkas(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  switch (data.action) {
    case "login": {
      const r = await call(`${h}/auth/login`, { method: "POST", headers: mkasHeaders(mac), json: { mac, password: data.key ?? "" } });
      if (failed(r)) return fail(r, "MAC ou Device Key inválidos");
      const token = extractToken(r.body);
      if (!token) return fail(r, "O portal não devolveu o acesso");
      return { ok: true as const, token, cookie: "", expires: extractExpiry(r.body) };
    }
    case "list": {
      const r = await call(`${h}/my-playlists`, { headers: mkasHeaders(mac, data.token) });
      if (failed(r)) return fail(r, "Não foi possível ler as playlists");
      return { ok: true as const, playlists: extractPlaylists(r.body), expires: extractExpiry(r.body) };
    }
    case "save": {
      const p = data.playlist!;
      const json: Record<string, unknown> = {
        mac_address: mac, playlist_name: p.name, playlist_url: p.url, playlist_type: "URL",
        is_protected: !!p.pin, pin: p.pin ?? "",
      };
      if (p.id) json["playlist_id"] = p.id;
      const r = await call(`${h}/mutate-playlist`, { method: "POST", headers: mkasHeaders(mac, data.token), json });
      return failed(r) ? fail(r, "Não foi possível salvar") : { ok: true as const };
    }
    case "delete": {
      const r = await call(`${h}/delete-playlist`, { method: "DELETE", headers: mkasHeaders(mac, data.token), json: { mac_address: mac, playlist_id: data.playlistId } });
      return failed(r) ? fail(r, "Não foi possível excluir") : { ok: true as const };
    }
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

/** The portal's SVG repeats width/height on the root tag, which browsers reject as an image. Keep the first of each. */
function cleanSvg(svg: string) {
  return svg.replace(/<svg\b([^>]*)>/, (_m, attrs: string) => {
    const seen = new Set<string>();
    const kept = attrs.replace(/\s([\w:-]+)="[^"]*"/g, (a: string, name: string) => (seen.has(name) ? "" : (seen.add(name), a)));
    return `<svg${kept}>`;
  }).replace(/<script[\s\S]*?<\/script>/gi, "");
}

// ---------- BOB / IBO ----------
async function bob(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  // Session is either a bearer token (IBO) or the portal's session cookie (Bob: connect.sid=...).
  const auth = (token?: string): Record<string, string> => {
    const t = token ?? "";
    const isCookie = t.includes("=");
    return {
      Origin: h, Referer: `${h}/dashboard`,
      ...(d.deviceBound ? { "X-Client-Origin": h } : {}),
      ...(isCookie ? { Cookie: t } : { Authorization: `Bearer ${t}`, "x-device-token": t, Cookie: `token=${t}` }),
    };
  };
  const deviceId = async (tokenOverride?: string) => {
    const r = await call(`${h}/frontend/device`, { headers: auth(tokenOverride ?? data.token), manual: true });
    const b = r.body as { device?: { _id?: unknown; mac_address?: unknown } } | null;
    if (failed(r) || !b?.device || typeof b.device._id !== "string" || !b.device._id
      || typeof b.device.mac_address !== "string" || b.device.mac_address.toLowerCase() !== mac.toLowerCase()) {
      throw new Error("Não foi possível confirmar o aparelho desta sessão. Conecte novamente.");
    }
    return b.device._id;
  };
  switch (data.action) {
    case "captcha": {
      const r = await call(`${h}/frontend/captcha/generate`, { headers: { Origin: h, Referer: d.referer ?? h } });
      const b = r.body as Record<string, unknown> | null;
      const svg = b && typeof b["svg"] === "string" ? cleanSvg(b["svg"]) : null;
      const token = b && typeof b["token"] === "string" ? b["token"] : "";
      if (!r.ok || !svg) return fail(r, "Não foi possível gerar o código de verificação");
      return { ok: true as const, svg, captchaToken: token, cookie: r.cookies.join("; ") };
    }
    case "login": {
      const r = await call(`${h}/frontend/device/login`, {
        method: "POST",
        headers: { Origin: h, Referer: d.referer ?? h, ...(d.deviceBound ? { "X-Client-Origin": h } : {}), ...(data.cookie ? { Cookie: data.cookie } : {}) },
        json: { mac_address: mac, device_key: data.key ?? "", captcha: (data.captcha ?? "").trim().toUpperCase(), token: data.captchaToken ?? "", ...(!d.deviceBound ? { captcha_token: data.captchaToken ?? "" } : {}) },
      });
      if (failed(r)) return fail(r, "MAC, Device Key ou código de verificação inválidos");
      const b = r.body as Record<string, unknown> | null;
      const bearer = extractToken(r.body);
      const session = [...(data.cookie ? data.cookie.split("; ") : []), ...r.cookies]
        .filter(Boolean)
        .reduce((m, c) => m.set(c.split("=")[0] ?? c, c), new Map<string, string>());
      const sessionCookie = [...session.values()].join("; ");
      const status = b && typeof b === "object" ? String(b["status"] ?? "").toLowerCase() : "";
      const msg = (extractMessage(r.body) ?? "").toLowerCase();
      const accepted = !!bearer || r.cookies.length > 0 || !!(b && typeof b === "object" && b["device"]) || ["success", "sucess"].includes(status) || msg.includes("success");
      if (!accepted) return fail(r, "O portal não devolveu o acesso");
      const token = bearer ?? sessionCookie;
      if (!token) return fail(r, "O portal não devolveu o acesso");
      let expires = extractExpiry(r.body);
      if (data.includeList) {
        try {
          let id: string | undefined;
          if (d.deviceBound) {
            const loginDev = (b && typeof b["device"] === "object" && b["device"] ? b["device"] : null) as { _id?: unknown; mac_address?: unknown } | null;
            if (typeof loginDev?._id === "string" && loginDev._id && typeof loginDev.mac_address === "string" && loginDev.mac_address.toLowerCase() === mac.toLowerCase()) {
              id = loginDev._id;
            } else {
              id = await deviceId(token);
            }
          }
          const lr = await call(`${h}/frontend/device/playlists`, { headers: auth(token), ...(id ? { method: "POST", json: { device_id: id } } : {}) });
          if (!failed(lr)) {
            expires = extractExpiry(lr.body) ?? expires;
            return { ok: true as const, token, cookie: sessionCookie, expires, playlists: extractPlaylists(lr.body) };
          }
        } catch {
          // Keep successful login; caller can fall back to an explicit list action.
        }
      }
      return { ok: true as const, token, cookie: sessionCookie, expires };
    }
    case "list": {
      const id = d.deviceBound ? await deviceId() : undefined;
      const r = await call(`${h}/frontend/device/playlists`, { headers: auth(data.token), ...(id ? { method: "POST", json: { device_id: id } } : {}) });
      if (failed(r)) return fail(r, "Não foi possível ler as playlists");
      return { ok: true as const, playlists: extractPlaylists(r.body), expires: extractExpiry(r.body) };
    }
    case "save": {
      const p = data.playlist;
      if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
      if (d.deviceBound) {
        const id = await deviceId();
        const common = { device_id: id, playlist_name: p.name, username: "", password: "", playlist_type: "general", provider_email: "", provider_number: "", pin: p.pin ?? "" };
        const r = await call(p.id ? `${h}/frontend/device/editPlaylist/${encodeURIComponent(p.id)}` : `${h}/frontend/device/savePlaylist`, {
          method: p.id ? "PUT" : "POST", headers: auth(data.token), manual: true,
          json: p.id ? { ...common, url: p.url, is_protected: p.pin ? 1 : 0, epg_url: "", code: "", currentPin: data.pin ?? "" }
            : { ...common, current_playlist_url_id: -1, playlist_url: p.url, protect: p.pin ? 1 : 0, xml_url: "" },
        });
        return failed(r) ? fail(r, "Não foi possível salvar") : { ok: true as const };
      }
      const r = await call(`${h}/frontend/device/savePlaylist`, {
        method: "POST", headers: { ...auth(data.token), "X-Client-Origin": h },
        json: { current_playlist_url_id: p.id ? p.id : -1, playlist_url: p.url, playlist_name: p.name, username: "", password: "", playlist_type: "general", protect: h.includes("bobplayer") ? (p.pin ? 1 : 0) : (p.pin ? "true" : "false"), xml_url: "", pin: p.pin ?? "" },
      });
      return failed(r) ? fail(r, "Não foi possível salvar") : { ok: true as const };
    }
    case "delete": {
      const id = d.deviceBound ? await deviceId() : undefined;
      const r = await call(`${h}/frontend/device/deletePlayListUrl/${encodeURIComponent(data.playlistId ?? "")}`, { method: "DELETE", headers: auth(data.token), json: { pin: data.pin ?? "", ...(id ? { device_id: id } : {}) }, ...(d.deviceBound ? { manual: true } : {}) });
      return failed(r) ? fail(r, "Não foi possível excluir (confira o PIN)") : { ok: true as const };
    }
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

// ---------- ABE Player (Express site with session cookie) ----------
async function abe(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  const sess = (extra: Record<string, string> = {}) => ({ Origin: h, Referer: `${h}/mylist`, Cookie: data.token ?? "", "X-Requested-With": "XMLHttpRequest", ...extra });
  const readList = async (token = data.token ?? "") => {
    const r = await call(`${h}/mylist`, { headers: { Cookie: token, Referer: `${h}/login` }, manual: true });
    if (r.status >= 300 && r.status < 400) return null;
    const html = typeof r.body === "string" ? r.body : "";
    if (!r.ok || !html.includes("playlist-table")) return null;
    return { playlists: parseAbeList(html), expires: parseAbeExpiry(html) };
  };
  const checkPin = async (id: string) => {
    if (!d.generalPlaylist || !data.pin) return null;
    const r = await call(`${h}/checkPlaylistPinCode/${encodeURIComponent(id)}/${encodeURIComponent(data.pin)}`, { headers: sess(), manual: true });
    const b = r.body as Record<string, unknown> | null;
    return !r.ok || !b || typeof b !== "object" || b["status"] !== "success" ? fail(r, "PIN inválido") : null;
  };
  switch (data.action) {
    case "login": {
      const r = await call(`${h}/login`, { method: "POST", headers: { Origin: h, Referer: `${h}/login` }, urlencoded: data.appId === "cap-player" ? capLoginFields(mac, data.key ?? "") : { mac_address: mac, device_key: data.key ?? "" }, manual: true });
      if (r.status !== 302 || r.location !== "/mylist" || !r.cookies.length) return { ok: false as const, error: "MAC ou Device Key inválidos" };
      const token = r.cookies.join("; ");
      const l = await readList(token).then((x) => x, () => null);
      if ((d.generalPlaylist || d.confirmPlaylistSession) && !l) return { ok: false as const, error: "O portal não confirmou a conexão. Conecte novamente." };
      return { ok: true as const, token, cookie: token, expires: l?.expires ?? null, ...(data.includeList && l ? { playlists: l.playlists } : {}) };
    }
    case "list": {
      const l = await readList();
      if (!l) return { ok: false as const, error: "Sessão expirada. Conecte novamente." };
      return { ok: true as const, ...l };
    }
    case "save": {
      const p = data.playlist;
      if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
      const pinError = p.id ? await checkPin(p.id) : null;
      if (pinError) return pinError;
      const send = (path: string) => call(`${h}${path}`, { method: "POST", headers: sess(), manual: true, urlencoded: { current_playlist_url_id: p.id || "-1", playlist_name: p.name.trim(), playlist_url: p.url.trim(), protect: p.pin ? "1" : "0", pin: p.pin ?? "", ...(d.generalPlaylist ? { playlist_type: "general", user_name: "", password: "" } : {}) } });
      // Some portals of this family serve the save route under /device; a 404 means nothing was delivered, so trying that path is safe.
      let r = await send("/savePlaylist");
      if (r.status === 404) r = await send("/device/savePlaylist");
      const b = r.body as Record<string, unknown> | null;
      if (!r.ok || !b || typeof b !== "object" || b["status"] !== "success") return fail(r, "Não foi possível salvar");
      return { ok: true as const };
    }
    case "delete": {
      if ((d.generalPlaylist || d.confirmPlaylistSession) && !data.playlistId) return { ok: false as const, error: "Identificador da playlist ausente." };
      const pinError = await checkPin(data.playlistId ?? "");
      if (pinError) return pinError;
      const r = await call(`${h}/deletePlayListUrl`, { method: "DELETE", headers: sess(), manual: true, urlencoded: { playlist_url_id: data.playlistId ?? "" } });
      const b = r.body as Record<string, unknown> | null;
      if (!r.ok || !b || typeof b !== "object" || b["status"] !== "success") return fail(r, "Não foi possível excluir");
      return { ok: true as const };
    }
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

// ---------- KING 4K (MAC only, verification code on every send) ----------
async function king(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  const headers = (cookie?: string): Record<string, string> => ({ Origin: h, Referer: d.referer ?? h, "X-Client-Origin": h, "X-Site-Key": "king4k", ...(cookie ? { Cookie: cookie } : {}) });
  switch (data.action) {
    case "captcha": {
      const r = await call(`${h}/frontend/captcha/generate`, { headers: headers() });
      const b = r.body as Record<string, unknown> | null;
      const svg = b && typeof b["svg"] === "string" ? cleanSvg(b["svg"]) : null;
      const token = b && typeof b["token"] === "string" ? b["token"] : "";
      if (!r.ok || !svg || !token) return fail(r, "Não foi possível gerar o código de verificação");
      return { ok: true as const, svg, captchaToken: token, cookie: r.cookies.join("; ") };
    }
    case "login":
      // The portal has no login: each send carries the MAC and its own verification code.
      return { ok: true as const, token: UPLOAD_SESSION, expires: null };
    case "list":
      return { ok: true as const, playlists: [] };
    case "save": {
      const p = data.playlist;
      if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
      if (p.id) return { ok: false as const, error: "Este app não permite editar listas pelo site. Envie uma nova lista ou edite na TV." };
      if (p.pin) return { ok: false as const, error: "Este app não oferece proteção por PIN no envio pelo site." };
      if (!data.captcha?.trim() || !data.captchaToken) return { ok: false as const, error: "Código de verificação ausente. Tente enviar novamente." };
      const r = await call(`${h}/frontend/device/savePlaylistByMacOnly`, {
        method: "POST", manual: true, headers: headers(data.cookie),
        json: { mac_address: mac, current_playlist_url_id: -1, playlist_name: p.name.trim(), playlist_url: p.url.trim(), captcha: data.captcha.trim().toUpperCase(), token: data.captchaToken },
      });
      if (failed(r)) return fail(r, "Não foi possível enviar a lista");
      return { ok: true as const };
    }
    case "delete":
      return { ok: false as const, error: "Este app só apaga todas as listas de uma vez pelo site. Exclua direto na TV." };
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

// ---------- "Upload Playlist" page (MAC + Device Key, no login) ----------
async function uploadPage(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  const key = (data.token ?? "").slice(UPLOAD_SESSION.length);
  switch (data.action) {
    case "list":
      // The upload page cannot read the lists already on the TV.
      return { ok: true as const, playlists: [] };
    case "save": {
      const p = data.playlist;
      if (!p) return { ok: false as const, error: "Dados da playlist ausentes." };
      if (p.id) return { ok: false as const, error: "Este app não permite editar listas pelo site. Envie uma nova lista ou edite na TV." };
      const site = h.replace("://api.", "://");
      if (d.macOnly && p.pin) return { ok: false as const, error: "Este app não oferece proteção por PIN no envio pelo site." };
      const form = new FormData();
      if (d.macOnly) { form.set("name", p.name.trim()); form.set("mac", mac); form.set("url", p.url.trim()); }
      const r = await call(`${h}${d.macOnly ? "/api/playlist_with_mac" : "/api/device/send_playlist"}`, {
        method: "POST", manual: true,
        headers: { Origin: site, Referer: `${site}/`, ...(!d.macOnly ? { Authorization: "Bearer null" } : {}) },
        ...(d.macOnly ? { form } : { json: { name: p.name.trim(), mac, device_key: key, playlist: p.url.trim() } }),
      });
      if (failed(r)) {
        const msg = (extractMessage(r.body) ?? "").toLowerCase();
        if (msg.includes("wrong key")) return { ok: false as const, error: "Device Key inválida. Abra a tela \"Add Playlist\" no app da TV e confira a chave." };
        return fail(r, "Não foi possível enviar a lista");
      }
      return { ok: true as const };
    }
    case "delete":
      return { ok: false as const, error: "Este app não permite excluir listas pelo site. Exclua direto na TV." };
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

// ---------- QuickPlayer engine ----------
async function quick(d: PortalDriver, data: Input, mac: string) {
  const h = d.host;
  if (d.uploadPage && data.action !== "login") {
    if (!isUploadSession(data.token)) return { ok: false as const, error: "Sessão expirada. Conecte novamente." };
    return uploadPage(d, data, mac);
  }
  if (d.macOnly && data.action !== "login") return { ok: false as const, error: "Sessão expirada. Conecte novamente." };
  const auth = { Authorization: `Bearer ${data.token ?? ""}` };
  const add = async (p: NonNullable<Input["playlist"]>) => {
    const f = new FormData();
    f.set("name", p.name); f.set("mac", mac); f.set("url", p.url);
    f.set("is_protected", p.pin ? "true" : "false");
    if (p.pin) { f.set("pin", p.pin); f.set("confirm_pin", p.pin); }
    return call(`${h}/api/playlist_with_mac`, { method: "POST", headers: auth, form: f });
  };
  const numId = (id: string) => (/^\d+$/.test(id) ? Number(id) : id);
  const del = async (id: string) => {
    const r = await call(`${h}/api/delete_playlist`, { method: "POST", headers: auth, json: { id: numId(id) } });
    return failed(r) ? call(`${h}/api/palylist_from_web`, { method: "DELETE", headers: auth, json: { id: numId(id) } }) : r;
  };
  switch (data.action) {
    case "login": {
      if (d.uploadPage) {
        const v = await call(`${h}/api/validate_mac?mac=${encodeURIComponent(mac)}`, { manual: true }).catch(() => null);
        // Lists only reach the TV through the portal's "Upload Playlist" page (MAC + Device Key per list), so always use it.
        const vb = (v?.body ?? null) as { error?: unknown; message?: unknown } | null;
        const info = vb && typeof vb.message === "object" && vb.message ? vb.message as Record<string, unknown> : null;
        if (!v || failed(v) || !info) return { ok: false as const, error: "MAC não encontrado neste app. Confira o app escolhido e o MAC." };
        if (d.macOnly && info["exists"] !== true && (typeof info["mac"] !== "string" || info["mac"].toLowerCase() !== mac.toLowerCase())) return { ok: false as const, error: "O portal não confirmou o MAC informado." };
        if (!d.macOnly && !(data.key ?? "").trim()) return { ok: false as const, error: "Informe a Device Key mostrada na tela \"Add Playlist\" do app." };
        const expires = info["payed"] ? "Licença paga" : info["free_trial"] != null ? `Teste: ${String(info["free_trial"])} dia(s)` : null;
        return { ok: true as const, token: `${UPLOAD_SESSION}${d.macOnly ? "mac" : (data.key ?? "").trim()}`, cookie: "", expires };
      }
      const [v, r] = await Promise.all([
        call(`${h}/api/validate_mac?mac=${encodeURIComponent(mac)}`, { manual: true }).catch(() => null),
        call(`${h}/api/login_by_mac`, { method: "POST", json: { mac, key: (data.key ?? "").trim() } }),
      ]);
      if (failed(r)) return fail(r, "MAC ou Device Key inválidos");
      // FunPlay/QuickPlayer return the JWT as the "message" string.
      const m = (r.body as { message?: unknown } | null)?.message;
      const b = (r.body ?? {}) as Record<string, unknown>;
      const token = typeof m === "string" && m.startsWith("eyJ") ? m
        : typeof b["token"] === "string" ? b["token"] as string
        : typeof b["access_token"] === "string" ? b["access_token"] as string
        : extractToken(r.body) ?? (typeof m === "string" && m.length > 20 && !m.includes(" ") ? m : null);
      if (!token) return { ok: false as const, error: "Falha ao autenticar: token de acesso não encontrado." };
      const vm = (v?.body as { message?: Record<string, unknown> } | undefined)?.message;
      return { ok: true as const, token, cookie: "", expires: extractExpiry(v?.body) ?? (vm ? (vm["payed"] ? "Licença paga" : vm["free_trial"] != null ? `Teste: ${String(vm["free_trial"])} dia(s)` : null) : null) };
    }
    case "list": {
      const r = await call(`${h}/api/device`, { headers: auth });
      if (failed(r)) return fail(r, "Não foi possível ler as playlists");
      const msg = (r.body as { message?: unknown } | null)?.message;
      return { ok: true as const, playlists: extractPlaylists(msg ?? r.body), expires: extractExpiry(msg) };
    }
    case "save": {
      const p = data.playlist!;
      const json: Record<string, unknown> = { mac, name: p.name.trim(), url: p.url.trim(), pin: p.pin ?? "", is_protected: !!p.pin };
      if (p.id) json["id"] = numId(p.id);
      const direct = await call(`${h}/api/save_playlist`, { method: "POST", headers: auth, json });
      if (!failed(direct)) return { ok: true as const };
      // X-Players engine (e.g. Brasil IPTV): POST /api/playlist to add, PUT to edit.
      const xp: Record<string, unknown> = { name: p.name.trim(), url: p.url.trim(), epg_url: "" };
      if (p.id) xp["id"] = numId(p.id);
      if (p.pin) { xp["pin"] = p.pin; xp["confirm_pin"] = p.pin; xp["is_protected"] = true; }
      const xr = await call(`${h}/api/playlist`, { method: p.id ? "PUT" : "POST", headers: auth, json: xp });
      if (!failed(xr)) return { ok: true as const };
      if (p.id) { const rd = await del(p.id); if (failed(rd)) return fail(rd, "Não foi possível substituir a lista antiga"); }
      const r = await add(p);
      return failed(r) ? fail(r, "Não foi possível salvar") : { ok: true as const };
    }
    case "delete": {
      const r = await del(data.playlistId ?? "");
      return failed(r) ? fail(r, "Não foi possível excluir") : { ok: true as const };
    }
    default:
      return { ok: false as const, error: "Ação não suportada." };
  }
}

export type PortalResult =
  | { ok: false; error: string }
  | { ok: true; svg?: string; captchaToken?: string; cookie?: string; token?: string; expires?: string | null;
      playlists?: { id: string; name: string; url: string; protected: boolean }[] };

export const portalAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }): Promise<PortalResult> => {
    await assertAnyFeature(context.supabase, ["clientes", "playlists", "troca-dns", "manual-apps"]);
    const driver = getDriver(data.appId);
    if (!driver) return { ok: false, error: "Este aplicativo não tem conexão direta." };
    if ((data.action === "save") && !data.playlist) return { ok: false, error: "Dados da playlist ausentes." };
    if (["list", "save", "delete"].includes(data.action) && !data.token) return { ok: false, error: "Sessão expirada. Conecte novamente." };
    const mac = macFor(driver, data.mac);
    const dispatch = async (payload: Input): Promise<PortalResult> => {
      if (driver.family === "flix-pro") return await flixProPortal(payload, mac, call);
      if (driver.family === "vu") return await vuPlayerPortal(payload, mac, call);
      if (driver.family === "ative") return await iboSmartersPortal(payload, mac, call);
      if (driver.family === "ib-pro") return await ibPlayerPortal(payload, mac, call);
      if (driver.family === "automation") return await automationPortal(driver.host, payload, mac, process.env["AUTOMATION_SECRET"]);
      if (driver.family === "epic") return await epicPortal(driver.host, payload, mac, call);
      if (driver.family === "mkas") return await mkas(driver, payload, mac);
      if (driver.family === "bob") return await bob(driver, payload, mac);
      if (driver.family === "king") return await king(driver, payload, mac);
      if (driver.family === "abe") return await abe(driver, payload, mac);
      return await quick(driver, payload, mac);
    };
    try {
      const result = await dispatch(data);
      if (
        data.action === "login" &&
        data.includeList &&
        result.ok &&
        result.token &&
        !Array.isArray(result.playlists) &&
        !isUploadSession(result.token) &&
        !driver.uploadPage
      ) {
        const listed = await dispatch({ ...data, action: "list", token: result.token }).catch(() => null);
        if (listed?.ok && Array.isArray(listed.playlists)) {
          return {
            ...result,
            playlists: listed.playlists,
            expires: listed.expires ?? result.expires ?? null,
          };
        }
      }
      return result;
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  });

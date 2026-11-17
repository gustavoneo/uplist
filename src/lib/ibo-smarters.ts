import type { PortalInput, PortalResult } from "./portal.functions";
import { extractExpiry, extractMessage, extractToken, friendlyPortalError } from "./portal-drivers";

const HOST = "https://ativeplay-production-production.up.railway.app";
const SITE = "https://ibosmartersplayer.com";
type Reply = { ok: boolean; status: number; body: unknown };
type Request = (url: string, init: { method?: string; headers?: Record<string, string>; json?: unknown; manual?: boolean }) => Promise<Reply>;
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

/** Official device-web session and playlist contracts; never replay a write. */
export async function iboSmartersPortal(data: PortalInput, mac: string, request: Request): Promise<PortalResult> {
  const send = (path: string, method = "GET", json?: unknown) => request(`${HOST}/api${path}`, {
    method, manual: true, headers: { Origin: SITE, Referer: `${SITE}/`,
      ...(data.action !== "login" && data.token ? { Authorization: `Bearer ${data.token}` } : {}) },
    ...(json !== undefined ? { json } : {}),
  });
  const accepted = (r: Reply) => r.ok && object(r.body)?.["success"] !== false && object(r.body)?.["error"] !== true;
  const failure = (r: Reply, fallback: string): PortalResult => ({ ok: false,
    error: r.status === 401 || r.status === 403 ? "A sessão do IBO Smarters expirou (dura 30 minutos). Conecte o aparelho novamente."
      : friendlyPortalError(extractMessage(r.body) || fallback) });
  switch (data.action) {
    case "login": {
      if (!data.key?.trim()) return { ok: false, error: "Informe a Device Key do aparelho." };
      const r = await send("/web/device/login", "POST", { mac, deviceKey: data.key.trim() });
      const token = extractToken(r.body);
      if (!accepted(r) || !token) return failure(r, "MAC ou Device Key inválidos.");
      return { ok: true, token, cookie: "", expires: extractExpiry(r.body) };
    }
    case "list": {
      const r = await send("/web/device/me");
      const body = object(r.body);
      if (!accepted(r) || !body || typeof body["mac"] !== "string" || body["mac"].toUpperCase() !== mac || !Array.isArray(body["playlists"])) {
        return failure(r, "O portal não confirmou o aparelho desta sessão. Conecte novamente.");
      }
      const playlists: NonNullable<Extract<PortalResult, { ok: true }>["playlists"]> = [];
      for (const item of body["playlists"]) {
        const p = object(item);
        if (!p || (typeof p["id"] !== "string" && typeof p["id"] !== "number")) continue;
        const id = String(p["id"]);
        const protectedList = p["protected"] === true;
        let url = typeof p["url"] === "string" ? p["url"] : "";
        let name = typeof p["name"] === "string" ? p["name"] : "Sem nome";
        if (!protectedList && !url && !p["providerDns"]) {
          const revealed = await send(`/web/device/playlists/${encodeURIComponent(id)}/reveal`, "POST", {});
          if (!accepted(revealed)) return failure(revealed, "Não foi possível ler a playlist.");
          const details = object(revealed.body);
          if (typeof details?.["url"] === "string") url = details["url"];
          if (typeof details?.["name"] === "string") name = details["name"];
        }
        playlists.push({ id, name, url, protected: protectedList });
      }
      return { ok: true, playlists, expires: extractExpiry(body) };
    }
    case "save": {
      const p = data.playlist;
      if (!p) return { ok: false, error: "Dados da playlist ausentes." };
      const r = p.id
        ? await send(`/web/device/playlists/${encodeURIComponent(p.id)}`, "PATCH", {
          name: p.name.trim(), url: p.url.trim(), ...((data.pin ?? p.pin) ? { pin: data.pin ?? p.pin } : {}),
          ...(p.pin ? { protect: true, newPin: p.pin } : {}),
        })
        : await send("/playlist/register-direct", "POST", {
          mac, playlistName: p.name.trim(), playlistUrl: p.url.trim(), ...(p.pin ? { webPin: p.pin } : {}),
        });
      if (!accepted(r) || (!p.id && object(r.body)?.["success"] !== true)) return failure(r, "Não foi possível salvar a playlist.");
      // Official portal follow-ups: associate links a new list to the device, select forces TV sync.
      // Each is a distinct step sent once; never replay register/PATCH.
      let playlistId = p.id;
      if (!p.id) {
        const hash = object(r.body)?.["playlistHash"];
        if (typeof hash !== "string" || !hash) return { ok: false, error: "A playlist foi registrada, mas o portal não confirmou o vínculo com a TV. Verifique antes de reenviar." };
        const assoc = await send("/playlist/associate", "POST", { mac, playlistHash: hash });
        if (!accepted(assoc)) return failure(assoc, "A playlist foi registrada, mas não foi vinculada à TV. Verifique antes de reenviar.");
        const b = object(assoc.body);
        const id = b?.["id"] ?? object(b?.["playlist"])?.["id"] ?? b?.["playlistId"];
        playlistId = typeof id === "string" || typeof id === "number" ? String(id) : undefined;
      }
      if (playlistId) {
        const sel = await send(`/web/device/playlists/${encodeURIComponent(playlistId)}/select`, "POST", {});
        if (!accepted(sel)) return failure(sel, "A playlist foi salva, mas a TV não confirmou a troca. Reinicie o app na TV.");
      }
      return { ok: true };
    }
    case "delete": {
      if (!data.playlistId) return { ok: false, error: "Identificador da playlist ausente." };
      const r = await send(`/web/device/playlists/${encodeURIComponent(data.playlistId)}`, "DELETE", data.pin ? { pin: data.pin } : {});
      return accepted(r) ? { ok: true } : failure(r, "Não foi possível excluir a playlist.");
    }
    default: return { ok: false, error: "Ação não suportada." };
  }
}
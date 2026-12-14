import type { PortalInput } from "@/lib/portal.functions";

/** UpLIST app IDs mapped to the automation service's driver names. */
export const AUTOMATION_APPS: Record<string, string> = { "fun-play-pro": "funplay", "duplecast-iptv": "duplecast" };
/** Session marker: the automation service logs in on every call, so the session only keeps the Device Key. */
export const AUTOMATION_SESSION = "auto:";

const MESSAGES: Record<string, string> = {
  login_failed: "Device ID/MAC ou Device Key inválidos.",
  turnstile: "A verificação humana do portal não foi concluída. Tente novamente em instantes.",
  busy: "Muitos envios ao mesmo tempo. Aguarde um pouco e tente novamente.",
  not_found: "Playlist não encontrada neste aparelho.",
  url_not_xtream: "O Duplecast só aceita listas no formato com usuário e senha (get.php?username=...&password=...).",
  edit_unsupported: "Este app não permite editar listas. Apague a antiga e envie uma nova.",
  edit_unconfirmed: "O portal não confirmou a edição. Confira na TV antes de tentar de novo.",
};

type Remote = { id: string; name: string; url: string; protected?: boolean };
/** Apps whose portal lets the automation service edit an existing list in place. */
const EDITABLE = new Set(["duplecast"]);

/** Lists, uploads and deletes through the automation service. Writes are never retried, since they may already have happened. */
export async function automationPortal(host: string, data: PortalInput, mac: string, secret: string | undefined) {
  const app = AUTOMATION_APPS[data.appId];
  if (!app) return { ok: false as const, error: "Aplicativo sem automação." };
  if (data.action === "login") {
    const key = (data.key ?? "").trim();
    if (!key) return { ok: false as const, error: "Informe a Device Key." };
    return { ok: true as const, token: `${AUTOMATION_SESSION}${key}`, cookie: "", expires: null };
  }
  if (!(data.token ?? "").startsWith(AUTOMATION_SESSION)) return { ok: false as const, error: "Sessão expirada. Conecte novamente." };
  const deviceKey = (data.token ?? "").slice(AUTOMATION_SESSION.length);
  let path: string; let extra: Record<string, string>; let failText: string;
  if (data.action === "list") { path = "/list-playlists"; extra = {}; failText = "Não foi possível ler as listas"; }
  else if (data.action === "delete") {
    if (!data.playlistId) return { ok: false as const, error: "Identificador da playlist ausente." };
    path = "/delete-playlist"; extra = { playlistId: data.playlistId }; failText = "Não foi possível excluir a lista";
  } else if (data.action === "save" && data.playlist) {
    if (data.playlist.id && !EDITABLE.has(app)) return { ok: false as const, error: MESSAGES["edit_unsupported"] ?? "" };
    path = "/upload-playlist"; failText = data.playlist.id ? "Não foi possível editar a lista" : "Não foi possível enviar a lista";
    extra = { playlistName: data.playlist.name, playlistUrl: data.playlist.url, ...(data.playlist.id ? { playlistId: data.playlist.id } : {}), ...(data.playlist.pin ? { pin: data.playlist.pin } : {}) };
  } else return { ok: false as const, error: "Ação não suportada." };
  if (!secret) { console.error("[automation] AUTOMATION_SECRET ausente"); return { ok: false as const, error: "Serviço de envio automático não configurado." }; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120_000);
  try {
    const r = await fetch(`${host}${path}`, {
      method: "POST", signal: ctrl.signal, redirect: "manual",
      headers: { "Content-Type": "application/json", "X-Automation-Secret": secret },
      body: JSON.stringify({ app, deviceId: mac, deviceKey, ...extra }),
    });
    const body = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; playlists?: Remote[] } | null;
    if (r.ok && body?.ok) {
      if (data.action !== "list") return { ok: true as const };
      const playlists = (Array.isArray(body.playlists) ? body.playlists : []).filter((p) => p && typeof p.id === "string" && p.id)
        .map((p) => ({ id: p.id, name: String(p.name ?? ""), url: String(p.url ?? ""), protected: p.protected === true }));
      return { ok: true as const, playlists, expires: null };
    }
    console.error("[automation]", path, app, r.status, body?.error);
    const code = Object.keys(MESSAGES).find((k) => (body?.error ?? "").includes(k));
    const check = data.action === "list" ? "" : " Confira na TV antes de tentar de novo.";
    return { ok: false as const, error: code ? MESSAGES[code] ?? "" : `${failText} (código ${r.status}).${check}` };
  } catch (e) {
    console.error("[automation] transport", (e as Error).message);
    return { ok: false as const, error: ctrl.signal.aborted ? "O portal demorou demais. Confira na TV antes de tentar de novo." : "Serviço de envio automático indisponível." };
  } finally { clearTimeout(timer); }
}

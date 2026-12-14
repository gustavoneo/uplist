import type { PortalInput } from "@/lib/portal.functions";
import { UPLOAD_SESSION } from "@/lib/portal-drivers";

/** UpLIST app IDs mapped to the automation service's driver names. */
export const AUTOMATION_APPS: Record<string, string> = { "fun-play-pro": "funplay", "duplecast-iptv": "duplecast" };

const MESSAGES: Record<string, string> = {
  login_failed: "Device ID/MAC ou Device Key inválidos.",
  turnstile: "A verificação humana do portal não foi concluída. Tente novamente em instantes.",
  busy: "Muitos envios ao mesmo tempo. Aguarde um pouco e tente novamente.",
};

/** Upload-only: login just keeps the Device Key; save asks the automation service to submit the list. Never retried, since delivery may already have happened. */
export async function automationPortal(host: string, data: PortalInput, mac: string, secret: string | undefined) {
  const app = AUTOMATION_APPS[data.appId];
  if (!app) return { ok: false as const, error: "Aplicativo sem automação." };
  if (data.action === "login") {
    const key = (data.key ?? "").trim();
    if (!key) return { ok: false as const, error: "Informe a Device Key." };
    return { ok: true as const, token: `${UPLOAD_SESSION}${key}`, cookie: "", expires: null };
  }
  if (data.action !== "save" || !data.playlist) return { ok: false as const, error: "Este app só permite enviar listas; gerencie as antigas na TV." };
  if (!secret) { console.error("[automation] AUTOMATION_SECRET ausente"); return { ok: false as const, error: "Serviço de envio automático não configurado." }; }
  const deviceKey = (data.token ?? "").slice(UPLOAD_SESSION.length);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120_000);
  try {
    const r = await fetch(`${host}/upload-playlist`, {
      method: "POST", signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "X-Automation-Secret": secret },
      body: JSON.stringify({ app, deviceId: mac, deviceKey, playlistName: data.playlist.name, playlistUrl: data.playlist.url }),
    });
    const body = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (r.ok && body?.ok) return { ok: true as const };
    console.error("[automation]", app, r.status, body?.error);
    const code = Object.keys(MESSAGES).find((k) => (body?.error ?? "").includes(k));
    return { ok: false as const, error: code ? MESSAGES[code] ?? "" : `Não foi possível enviar a lista (código ${r.status}). Confira na TV antes de reenviar.` };
  } catch (e) {
    console.error("[automation] transport", (e as Error).message);
    return { ok: false as const, error: ctrl.signal.aborted ? "O envio demorou demais. Confira na TV antes de reenviar." : "Serviço de envio automático indisponível." };
  } finally { clearTimeout(timer); }
}

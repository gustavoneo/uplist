import type { Client, Playlist } from "@/lib/clients";
import { getDriver, needsCaptcha, friendlyPortalError, isUploadSession } from "@/lib/portal-drivers";
import type { PortalInput } from "@/lib/portal.functions";
import { queuedPortalAction } from "@/lib/queued-portal";
import { solveCaptcha } from "@/lib/captcha.functions";
import { captchaPng } from "@/lib/captcha-image";

export async function deviceCall(c: Client, extra: Omit<PortalInput, "appId" | "mac">) {
  try {
    const r = await queuedPortalAction({ data: { appId: c.appId, mac: c.mac, ...extra } });
    return r.ok ? r : { ...r, error: friendlyPortalError(r.error) };
  } catch (e) { return { ok: false as const, error: friendlyPortalError(e) }; }
}

/** Logs into the device's official portal, reading IBO/Bob verification codes automatically. */
export async function autoLogin(c: Client, tries = 5): Promise<string> {
  if (!needsCaptcha(c.appId)) {
    const r = await deviceCall(c, { action: "login", key: c.key });
    if (!r.ok || !r.token) throw new Error(r.ok ? "Portal não liberou o acesso" : r.error);
    return r.token;
  }
  let last = "";
  for (let i = 0; i < tries; i++) {
    const cap = await deviceCall(c, { action: "captcha" });
    if (!cap.ok || !cap.svg) throw new Error(cap.ok ? "O portal não devolveu a verificação." : cap.error);
    const solved = await solveCaptcha({ data: { image: await captchaPng(cap.svg) } }).catch(() => ({ ok: false, code: "" }));
    if (!solved.ok) { last = "Não consegui ler o código"; continue; }
    const r = await deviceCall(c, { action: "login", key: c.key, captcha: solved.code, captchaToken: cap.captchaToken ?? "", cookie: cap.cookie ?? "" });
    if (r.ok && r.token) return r.token;
    last = r.ok ? "" : r.error;
    if (/device key|mac/i.test(last) && !/verifica|captcha|c[oó]digo/i.test(last)) break;
  }
  throw new Error(last || "Não foi possível entrar no portal");
}

/** Sends a new playlist to a device and returns the device's updated playlists. */
export async function sendPlaylistTo(c: Client, p: Playlist): Promise<Playlist[]> {
  const local = [...c.playlists, { ...p, id: crypto.randomUUID() }];
  if (!getDriver(c.appId)) return local;
  const token = await autoLogin(c);
  const r = await deviceCall(c, { action: "save", token, playlist: { name: p.name, url: p.url, ...(p.pin ? { pin: p.pin } : {}) } });
  if (!r.ok) throw new Error(r.error);
  if (isUploadSession(token)) return local;
  const l = await deviceCall(c, { action: "list", token });
  if (!l.ok || !l.playlists?.length) return local;
  return l.playlists.map((x) => ({ id: x.id, name: x.name, url: x.url, locked: x.protected, status: x.protected ? "protected" as const : "active" as const, ...(c.playlists.find((y) => y.id === x.id)?.pin ? { pin: c.playlists.find((y) => y.id === x.id)?.pin } : {}) }));
}

/** Logs into a device and returns its current playlists, or null when the app has no automatic portal. */
export async function readPlaylistsFrom(c: Client): Promise<Playlist[] | null> {
  const driver = getDriver(c.appId);
  if (!driver || driver.uploadPage) return null;
  const token = await autoLogin(c);
  const l = await deviceCall(c, { action: "list", token });
  if (!l.ok) throw new Error(l.error);
  return (l.playlists ?? []).map((x) => ({ id: x.id, name: x.name, url: x.url, locked: x.protected, status: x.protected ? "protected" as const : "active" as const, ...(c.playlists.find((y) => y.id === x.id)?.pin ? { pin: c.playlists.find((y) => y.id === x.id)?.pin } : {}) }));
}

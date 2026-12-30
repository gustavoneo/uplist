import { mergeRemotePlaylists, type Client, type Playlist } from "@/lib/clients";
import { getDriver, needsCaptcha, friendlyPortalError, isUploadSession } from "@/lib/portal-drivers";
import type { PortalInput } from "@/lib/portal.functions";
import { queuedPortalAction } from "@/lib/queued-portal";
import { solveCaptcha } from "@/lib/captcha.functions";
import { captchaPng } from "@/lib/captcha-image";
import { playlistIdentity } from "@/lib/migration-targets";
import type { RemotePlaylist } from "@/lib/portal-drivers";

export async function deviceCall(c: Client, extra: Omit<PortalInput, "appId" | "mac">) {
  try {
    const r = await queuedPortalAction({ data: { appId: c.appId, mac: c.mac, ...extra } });
    return r.ok ? r : { ...r, error: friendlyPortalError(r.error) };
  } catch (e) { return { ok: false as const, error: friendlyPortalError(e) }; }
}

async function autoLoginSession(
  c: Client,
  options: { tries?: number; includeList?: boolean } = {},
): Promise<{ token: string; playlists?: RemotePlaylist[] }> {
  const tries = options.tries ?? 5;
  const includeList = options.includeList ? { includeList: true as const } : {};
  if (!needsCaptcha(c.appId)) {
    const r = await deviceCall(c, { action: "login", key: c.key, ...includeList });
    if (!r.ok || !r.token) throw new Error(r.ok ? "Portal não liberou o acesso" : r.error);
    return { token: r.token, ...(Array.isArray(r.playlists) ? { playlists: r.playlists } : {}) };
  }
  let last = "";
  for (let i = 0; i < tries; i++) {
    const cap = await deviceCall(c, { action: "captcha" });
    if (!cap.ok || !cap.svg) throw new Error(cap.ok ? "O portal não devolveu a verificação." : cap.error);
    const solved = await solveCaptcha({ data: { image: await captchaPng(cap.svg) } }).catch(() => ({ ok: false, code: "" }));
    if (!solved.ok) { last = "Não consegui ler o código"; continue; }
    const r = await deviceCall(c, { action: "login", key: c.key, captcha: solved.code, captchaToken: cap.captchaToken ?? "", cookie: cap.cookie ?? "", ...includeList });
    if (r.ok && r.token) return { token: r.token, ...(Array.isArray(r.playlists) ? { playlists: r.playlists } : {}) };
    last = r.ok ? "" : r.error;
    if (/device key|mac/i.test(last) && !/verifica|captcha|c[oó]digo/i.test(last)) break;
  }
  throw new Error(last || "Não foi possível entrar no portal");
}

/** Logs into the device's official portal, reading IBO/Bob verification codes automatically. */
export async function autoLogin(c: Client, tries = 5): Promise<string> {
  const session = await autoLoginSession(c, { tries });
  return session.token;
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
  return mergeRemotePlaylists(local, l.playlists);
}

/** Save and confirm the new list before removing only source-bound old lists. */
export async function replaceMigratedPlaylistTo(c: Client, p: Playlist, oldUrl: string): Promise<{ playlists: Playlist[]; warning?: string }> {
  const source = playlistIdentity(oldUrl);
  if (!source) throw new Error("Lista de origem inválida; substituição bloqueada.");
  const sameUser = c.playlists.filter((item) => {
    const identity = playlistIdentity(item.url);
    return identity?.username === source.username;
  });
  const exactSource = sameUser.filter((item) => playlistIdentity(item.url)?.origin === source.origin);
  const localSource = exactSource.length ? exactSource : new Set(sameUser.map((item) => playlistIdentity(item.url)?.origin)).size === 1 ? sameUser : [];
  const oldOrigins = new Set([source.origin, ...localSource.flatMap((item) => { const identity = playlistIdentity(item.url); return identity ? [identity.origin] : []; })]);
  const belongs = (item: { url: string }) => {
    const identity = playlistIdentity(item.url);
    return identity?.username === source.username && oldOrigins.has(identity.origin);
  };
  const driver = getDriver(c.appId);
  if (!driver) throw new Error("Envio indisponível para este aplicativo.");
  const session = await autoLoginSession(c, { includeList: !driver.uploadPage });
  const token = session.token;
  const local = [...c.playlists.filter((item) => !belongs(item)), { ...p, id: localSource[0]?.id ?? crypto.randomUUID() }];
  if (driver.uploadPage || isUploadSession(token)) {
    const saved = await deviceCall(c, { action: "save", token, playlist: { name: p.name, url: p.url, ...(p.pin ? { pin: p.pin } : {}) } });
    if (!saved.ok) throw new Error(saved.error);
    return { playlists: local, warning: "Nova lista enviada. Este app não permite apagar a antiga remotamente; remova-a na TV." };
  }
  const before = Array.isArray(session.playlists)
    ? { ok: true as const, playlists: session.playlists }
    : await deviceCall(c, { action: "list", token });
  if (!before.ok || !before.playlists) throw new Error(before.ok ? "Não foi possível ler as listas antigas; nenhum envio realizado." : before.error);
  const map = (items: RemotePlaylist[]): Playlist[] => mergeRemotePlaylists([...c.playlists, p], items);
  const existingNew = before.playlists.find((item) => item.url === p.url && item.name === p.name);
  const old = before.playlists.filter((item) => belongs(item) && item.id !== existingNew?.id);
  if (old.some((item) => item.protected && !c.playlists.find((saved) => saved.id === item.id)?.pin))
    throw new Error("A lista antiga está protegida. Informe o PIN antes de substituir; nenhum envio realizado.");
  if (!existingNew) {
    const saved = await deviceCall(c, { action: "save", token, playlist: { name: p.name, url: p.url, ...(p.pin ? { pin: p.pin } : {}) } });
    if (!saved.ok) throw new Error(saved.error);
  }
  const confirmed = await deviceCall(c, { action: "list", token });
  if (!confirmed.ok || !confirmed.playlists) return { playlists: [...map(before.playlists), ...(existingNew ? [] : [{ ...p, id: crypto.randomUUID() }])], warning: "Envio solicitado, mas a nova lista não pôde ser confirmada. A antiga foi preservada; confira na TV antes de reenviar." };
  const newList = confirmed.playlists.find((item) => item.url === p.url && item.name === p.name);
  if (!newList) return { playlists: map(confirmed.playlists), warning: "A nova lista não apareceu na consulta do app. A antiga foi preservada; confira na TV antes de reenviar." };
  let snapshot = confirmed.playlists;
  for (const item of old.filter((item) => item.id !== newList.id)) {
    // Do not delete an ID whose URL changed between the reads.
    if (!snapshot.some((current) => current.id === item.id && current.url === item.url)) continue;
    const pin = c.playlists.find((saved) => saved.id === item.id)?.pin;
    const removed = await deviceCall(c, { action: "delete", token, playlistId: item.id, ...(pin ? { pin } : {}) });
    if (!removed.ok) return { playlists: map(snapshot), warning: `Nova lista confirmada, mas a antiga não foi removida: ${removed.error}. Confira na TV; o envio não será repetido.` };
    const readback = await deviceCall(c, { action: "list", token });
    if (!readback.ok || !readback.playlists) return { playlists: map(snapshot), warning: "Nova lista confirmada; remoção da antiga ainda não confirmada. Confira na TV antes de qualquer nova tentativa." };
    snapshot = readback.playlists;
    if (snapshot.some((current) => current.id === item.id)) return { playlists: map(snapshot), warning: "O app manteve a lista antiga após a remoção. Confira na TV; nenhuma ação será repetida." };
  }
  return { playlists: map(snapshot) };
}

/** Logs into a device and returns its current playlists, or null when the app has no automatic portal. */
export async function readPlaylistsFrom(c: Client): Promise<Playlist[] | null> {
  const driver = getDriver(c.appId);
  if (!driver || driver.uploadPage) return null;
  const session = await autoLoginSession(c, { includeList: true });
  if (Array.isArray(session.playlists)) return mergeRemotePlaylists(c.playlists, session.playlists);
  const l = await deviceCall(c, { action: "list", token: session.token });
  if (!l.ok) throw new Error(l.error);
  return mergeRemotePlaylists(c.playlists, l.playlists ?? []);
}

/** Removes every playlist that can be removed safely from one device; PIN-protected lists without a saved PIN are kept. Never retries a delete. */
export async function wipeDevicePlaylists(c: Client): Promise<{ playlists: Playlist[]; removed: number; kept: number; failed: number; manual: boolean }> {
  const driver = getDriver(c.appId);
  const keepLocal = (p: Playlist) => !!(p.locked && !p.pin);
  if (!driver || driver.uploadPage) {
    const playlists = c.playlists.filter(keepLocal);
    return { playlists, removed: c.playlists.length - playlists.length, kept: playlists.length, failed: 0, manual: !!driver };
  }
  const session = await autoLoginSession(c, { includeList: true });
  const token = session.token;
  if (isUploadSession(token)) return { playlists: c.playlists.filter(keepLocal), removed: 0, kept: 0, failed: 0, manual: true };
  const before = Array.isArray(session.playlists)
    ? { ok: true as const, playlists: session.playlists }
    : await deviceCall(c, { action: "list", token });
  if (!before.ok || !before.playlists) throw new Error(before.ok ? "Não foi possível ler as listas" : before.error);
  let removed = 0, kept = 0, failed = 0;
  for (const item of before.playlists) {
    const pin = c.playlists.find((s) => s.id === item.id)?.pin;
    if (item.protected && !pin) { kept++; continue; }
    const r = await deviceCall(c, { action: "delete", token, playlistId: item.id, ...(pin ? { pin } : {}) });
    if (r.ok) removed++; else failed++;
  }
  const after = await deviceCall(c, { action: "list", token });
  const source = after.ok && after.playlists ? after.playlists : before.playlists;
  const playlists = mergeRemotePlaylists(c.playlists, source);
  return { playlists, removed, kept, failed, manual: false };
}

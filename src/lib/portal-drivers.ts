// Browser-safe description of which apps have a direct portal integration.

export type DriverFamily = "mkas" | "bob" | "quick" | "abe" | "epic" | "ib-pro" | "ative" | "vu" | "king" | "flix-pro" | "automation";

export interface PortalDriver {
  family: DriverFamily;
  host: string;
  /** Login page used as Referer (bob family). */
  referer?: string;
  macCase: "lower" | "upper";
  /** Portal also accepts lists via its public "Upload Playlist" page (MAC + Device Key), used when MAC login is refused. */
  uploadPage?: boolean;
  /** Public playlist submission needs only MAC, with name/mac/url multipart fields. */
  macOnly?: boolean;
  /** BOB Premium requires device_id on playlist operations and a separate edit endpoint. */
  deviceBound?: boolean;
  /** Express portals that require explicit general playlist fields. */
  generalPlaylist?: boolean;
  /** Login must be confirmed by an authenticated playlist-page read. */
  confirmPlaylistSession?: boolean;
}

export const PORTAL_DRIVERS: Record<string, PortalDriver> = {
  "orion-play": { family: "quick", host: "https://api.orionplay.pro", macCase: "lower", uploadPage: true },
  "flix-pro-player": { family: "flix-pro", host: "https://api.flixproplayer.com", macCase: "lower" },
  "vu-player-pro": { family: "vu", host: "https://vuplayer.pro", macCase: "lower" },
  "ibo-smarters": { family: "ative", host: "https://ativeplay-production-production.up.railway.app", macCase: "upper" },
  "ib-player-pro": { family: "ib-pro", host: "https://api.iboproapp.com", macCase: "lower" },
  "epic-play": { family: "epic", host: "https://backend-epicplay.onrender.com", macCase: "upper" },
  "9xtream-4k-player": { family: "mkas", host: "https://api.mkas-media.com", macCase: "lower" },
  "bob-player": { family: "bob", host: "https://bobplayer.com", referer: "https://bobplayer.com/login", macCase: "lower" },
  "bob-premium": { family: "bob", host: "https://bobtvpremium.com", referer: "https://bobtvpremium.com/device/login", macCase: "lower", deviceBound: true },
  "ibo-xplayer": { family: "bob", host: "https://iboxxplayer.com", referer: "https://iboxxplayer.com/device/login", macCase: "upper", deviceBound: true },
  "king-4k": { family: "king", host: "https://king4kplayer.com", referer: "https://king4kplayer.com/manage-playlist-mac", macCase: "upper", uploadPage: true, macOnly: true },
  "ibo-player": { family: "bob", host: "https://iboplayer.com", referer: "https://iboplayer.com/device/login", macCase: "lower" },
  "ibo-player-pro": { family: "bob", host: "https://iboplayer.com", referer: "https://iboplayer.com/device/login", macCase: "lower" },
  "ibo-pro-player": { family: "bob", host: "https://iboplayer.com", referer: "https://iboplayer.com/device/login", macCase: "lower" },
  // Human-verified portals reached through the Owner's UpLIST Automation service (fixed host).
  "fun-play-pro": { family: "automation", host: "https://automation.uplist.site", macCase: "lower" },
  "duplecast-iptv": { family: "automation", host: "https://automation.uplist.site", macCase: "upper" },
  "fun-play": { family: "quick", host: "https://api.funplays.app", macCase: "upper" },
  qplay: { family: "quick", host: "https://qplayer.life", macCase: "upper" },
  "quick-player": { family: "quick", host: "https://quickplayer.app", macCase: "upper" },
  quickpro: { family: "quick", host: "https://quickpro.life", macCase: "upper" },
  "big-player": { family: "quick", host: "https://bigplayer.life", macCase: "upper" },
  playsim: { family: "quick", host: "https://api.appplaysim.com", macCase: "upper" },
  "brasil-iptv": { family: "quick", host: "https://api.brasiliptv.me", macCase: "lower", uploadPage: true },
  "box-player": { family: "quick", host: "https://api.boxplayer.io", macCase: "lower", uploadPage: true },
  "box-prime": { family: "quick", host: "https://api.boxprime.app", macCase: "lower", uploadPage: true },
  "box-lite": { family: "quick", host: "https://api.boxlite.app", macCase: "lower", uploadPage: true },
  "core-player": { family: "quick", host: "https://api.coreplayer.io", macCase: "lower", uploadPage: true },
  "fast-player": { family: "quick", host: "https://api.fast-player.net", macCase: "lower", uploadPage: true },
  "iptv-4k": { family: "quick", host: "https://api.iptv-4k.live", macCase: "lower", uploadPage: true },
  "iptv-plus": { family: "quick", host: "https://api.iptvpluseplayer.live", macCase: "lower", uploadPage: true },
  "iptv-pro": { family: "quick", host: "https://api.iptvproplayer.live", macCase: "lower", uploadPage: true },
  "iptv-play": { family: "quick", host: "https://api.tiviplayer.io", macCase: "lower", uploadPage: true },
  "focox-play": { family: "quick", host: "https://api.appacesso.com", macCase: "lower", uploadPage: true, macOnly: true },
  "iptv-player": { family: "quick", host: "https://api.iptvplayer.in", macCase: "lower", uploadPage: true, macOnly: true },
  "bob-pro": { family: "abe", host: "https://bobprotv.com", macCase: "lower", confirmPlaylistSession: true },
  "abe-player": { family: "abe", host: "https://abeplayertv.com", macCase: "lower" },
  "flixnet-player": { family: "abe", host: "https://flixnettv.com", macCase: "lower", confirmPlaylistSession: true },
  "cap-player": { family: "abe", host: "https://capplayer.com", macCase: "lower", generalPlaylist: true },
  "hd-player": { family: "quick", host: "https://api.hdplayer.live", macCase: "lower", uploadPage: true },
  "iptv-playerio": { family: "quick", host: "https://api.iptvplayer.io", macCase: "lower", uploadPage: true },
  "assist-plus": { family: "quick", host: "https://api.assistmaiss.com", macCase: "lower", uploadPage: true },
  "iptv-duplex-play": { family: "quick", host: "https://api.iptvduplex.com", macCase: "lower", uploadPage: true },
  "ultra-player": { family: "quick", host: "https://api.ultraplayer.net", macCase: "lower", uploadPage: true },
  "dream-tv": { family: "quick", host: "https://api.dreamtv.life", macCase: "lower", uploadPage: true },
  "smart-iptv-player": { family: "quick", host: "https://api.smart-iptv-player.com", macCase: "lower", uploadPage: true },
  "prime-iptv": { family: "quick", host: "https://api.primeiptv.live", macCase: "lower", uploadPage: true },
  "iptv-ott-player": { family: "quick", host: "https://api.simpletv.live", macCase: "lower", uploadPage: true },
};

/** Apps managed only through an external web portal: the panel links out instead of calling an API. */
export const EXTERNAL_PORTALS: Record<string, string> = {
  "ibo-player-pro-ibosol": "https://iboproapp.com",
};
export const externalPortal = (appId: string): string | undefined => EXTERNAL_PORTALS[appId];

/** Hides raw anti-bot/WAF strings (e.g. "w5568177.1793980236.Md...") behind a readable message. */
export function friendlyPortalError(raw: unknown): string {
  const msg = (typeof raw === "string" ? raw : raw instanceof Error ? raw.message : "") || "Erro desconhecido";
  if (/origin web server returned an invalid or incomplete response|web server is down|bad gateway|error (?:code[: ]*)?52[0-6]/i.test(msg))
    return "O portal do aplicativo está temporariamente indisponível. A verificação não pôde ser aberta; tente novamente mais tarde.";
  if (/^w\d+\.\d+\.\S+$/.test(msg.trim()) || (msg.startsWith("w") && msg.includes(".") && !msg.includes(" ") && msg.length > 25))
    return "O servidor do aplicativo bloqueou a conexão temporariamente. Tente novamente em instantes.";
  return msg;
}

/** Session marker for upload-page mode: the portal gives no login, so the Device Key itself is sent with each list. */
export const UPLOAD_SESSION = "upload:";
export const isUploadSession = (token?: string) => !!token && token.startsWith(UPLOAD_SESSION);

export const getDriver = (appId: string): PortalDriver | undefined => PORTAL_DRIVERS[appId];

/** True when the app has a direct UpLIST playlist integration; new drivers get the store badge automatically. */
export const hasUplistIntegration = (appId: string): boolean => appId in PORTAL_DRIVERS;

/** Upload-only capabilities are fixed by the app, even without a portal session. */
export const isUploadOnlyApp = (appId: string): boolean => getDriver(appId)?.uploadPage === true;

export const needsCaptcha = (appId: string) => getDriver(appId)?.family === "bob";
/** Portals that ask for a fresh verification code on every playlist send instead of at login. */
export const needsCaptchaPerSave = (appId: string) => getDriver(appId)?.family === "king";
export const needsDeviceKey = (appId: string) => !getDriver(appId)?.macOnly;

export function macFor(driver: PortalDriver, mac: string) {
  return driver.macCase === "upper" ? mac.toUpperCase() : mac.toLowerCase();
}

export interface RemotePlaylist { id: string; name: string; url: string; protected: boolean }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Finds the first array of playlist-like objects anywhere in a portal response. */
export function extractPlaylists(body: unknown, depth = 0): RemotePlaylist[] {
  if (depth > 5 || body == null) return [];
  if (Array.isArray(body)) {
    const items = body.filter(isObj);
    if (items.length && items.some((p) => ["url", "playlist_url", "link", "is_protected", "protect", "playlist_name", "playlist_type", "playlist_id", "playlist_url_id"].some((k) => k in p))) {
      return items.map((p) => ({
        id: String(p["id"] ?? p["_id"] ?? p["playlist_id"] ?? p["playlist_url_id"] ?? ""),
        name: String(p["name"] ?? p["playlist_name"] ?? p["title"] ?? "Sem nome"),
        url: String(p["url"] ?? p["playlist_url"] ?? p["link"] ?? ""),
        protected: [p["is_protected"], p["protect"], p["protected"]].some((v) => v === true || v === 1 || v === "true" || v === "1"),
      }));
    }
    for (const it of body) { const r = extractPlaylists(it, depth + 1); if (r.length) return r; }
    return [];
  }
  if (isObj(body)) {
    for (const k of ["playlists", "playlist_urls", "urls", "data", "message", "result", "device"]) {
      if (k in body) { const r = extractPlaylists(body[k], depth + 1); if (r.length) return r; }
    }
    for (const v of Object.values(body)) { const r = extractPlaylists(v, depth + 1); if (r.length) return r; }
  }
  return [];
}

/** Finds a session token in a login response. */
export function extractToken(body: unknown, depth = 0): string | null {
  if (depth > 4 || !isObj(body)) return null;
  for (const k of ["token", "access_token", "accessToken", "jwt"]) {
    const v = body[k];
    if (typeof v === "string" && v.length > 8) return v;
  }
  for (const v of Object.values(body)) { const t = extractToken(v, depth + 1); if (t) return t; }
  return null;
}

/** Finds an expiration-like date in a portal response. */
export function extractExpiry(body: unknown, depth = 0): string | null {
  if (depth > 4 || !isObj(body)) return null;
  for (const [k, v] of Object.entries(body)) {
    if (/expir|expire|valid_until|activation_expired/i.test(k) && (typeof v === "string" || typeof v === "number") && String(v).length >= 6) return String(v);
  }
  for (const v of Object.values(body)) { const t = extractExpiry(v, depth + 1); if (t) return t; }
  return null;
}

export function extractMessage(body: unknown): string | null {
  if (typeof body === "string") return body.slice(0, 200) || null;
  if (!isObj(body)) return null;
  for (const k of ["message", "msg", "error", "detail"]) {
    const v = body[k];
    if (typeof v === "string" && v) return v;
  }
  return null;
}

const unescapeHtml = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

/** ABE Player renders the lists as table rows on /mylist (name, url, edit button with the id). */
export function parseAbeList(html: string): RemotePlaylist[] {
  const body = html.split(/<tbody>/i)[1]?.split(/<\/tbody>/i)[0] ?? "";
  return [...body.matchAll(/<tr[\s\S]*?<\/tr>/gi)].flatMap((m) => {
    const row = m[0];
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1] ?? "");
    const id = /data-current_id="([^"]+)"/.exec(row)?.[1];
    if (!id || cells.length < 2) return [];
    const isProt = /data-protected="1"/.test(row);
    return [{ id, name: unescapeHtml(cells[0]!.replace(/<[^>]+>/g, "")), url: isProt ? "" : unescapeHtml(cells[1]!.replace(/<[^>]+>/g, "")), protected: isProt }];
  });
}

/** ABE Player shows the expiration as plain text on /mylist. */
export const parseAbeExpiry = (html: string) => /id="expire-date"[^>]*>([^<]+)</.exec(html)?.[1]?.trim() || null;

/** Apps whose portal can add and delete lists but never edit one in place. */
export const isAddOnlyApp = (appId: string) => appId === "fun-play-pro";

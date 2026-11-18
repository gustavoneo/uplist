// Shared, browser-safe helpers.

export function formatMac(input: string): string {
  const hex = input.replace(/[^0-9a-zA-Z]/g, "").toUpperCase().slice(0, 12);
  return hex.match(/.{1,2}/g)?.join(":") ?? "";
}

export function isValidMac(mac: string): boolean {
  return /^([0-9A-Z]{2}:){5}[0-9A-Z]{2}$/i.test(mac);
}

export function maskMac(mac: string): string {
  const p = mac.split(":");
  return p.length === 6 ? `${p[0]}:${p[1]}:••:••:${p[4]}:${p[5]}` : mac;
}

export interface XtreamCreds {
  host: string; // protocol://host:port
  username: string;
  password: string;
}

/** Extract host, username and password from a full M3U / Xtream link. */
export function parseM3uUrl(raw: string): XtreamCreds | null {
  try {
    const url = new URL(raw.trim());
    const username = url.searchParams.get("username");
    const password = url.searchParams.get("password");
    if (!username || !password) return null;
    return { host: `${url.protocol}//${url.host}`, username, password };
  } catch {
    return null;
  }
}

export function normalizeHost(h: string): string {
  let host = h.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(host)) host = `http://${host}`;
  return host;
}

/** True when a hostname points at localhost / private / link-local networks (SSRF guard). */
export function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

export const PROXY_ALLOWED_DOMAINS = [
  "9xtream4k.com", "mkas.media", "bobplayer.com", "iboplayer.com", "iboproapp.com",
  "funplays.app", "qplayer.life", "quickplayer.app", "quickplayerpro.com", "bigplayer.app",
];

export function isAllowedProxyHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return PROXY_ALLOWED_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

export function daysUntil(unixSeconds: number | null | undefined): number | null {
  if (!unixSeconds) return null;
  return Math.ceil((unixSeconds * 1000 - Date.now()) / 86_400_000);
}

export function relativeTime(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
}

/** Keeps international numbers intact; normalizes complete Brazilian numbers to DDD + local number. */
export function formatPhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  const completeBrazilian = digits.startsWith("55") && (digits.length === 12 || digits.length === 13);
  if (!completeBrazilian && input.trimStart().startsWith("+")) {
    // Keep a typed '+' (and partial DDI) so controlled inputs can be entered digit by digit.
    let count = 0;
    const international = input.trimStart().slice(1).replace(/[^\d ()-]/g, "");
    return "+" + Array.from(international).filter((char) => {
      if (/\d/.test(char)) count++;
      return count <= 15;
    }).join("");
  }
  if (!completeBrazilian && digits.length > 11) return `+${digits.slice(0, 15)}`;
  const national = completeBrazilian ? digits.slice(2) : digits;
  const d = national.slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  const ddd = d.slice(0, 2), rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd})${rest}`;
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd})${rest.slice(0, split)}-${rest.slice(split)}`;
}

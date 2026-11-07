/** Server address of a list URL, e.g. "http://srv.com:8080". Null when it isn't a valid address. */
export function dnsOf(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `http://${t}`);
    if (!u.hostname) return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch { return null; }
}

/** Swaps only the server address, keeping user, password and every other part of the list URL. Null when the URL isn't on the old server. */
export function swapDns(url: string, oldDns: string, newDns: string): string | null {
  const from = dnsOf(oldDns), to = dnsOf(newDns), cur = dnsOf(url);
  if (!from || !to || !cur || cur !== from || from === to) return null;
  const u = new URL(url.trim());
  return `${to}${u.pathname}${u.search}${u.hash}`;
}

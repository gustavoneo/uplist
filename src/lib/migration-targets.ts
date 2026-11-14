import { personKey, type Client } from "./clients";

export function playlistIdentity(value: string): { origin: string; username: string } | null {
  try {
    const url = new URL(value);
    const username = url.searchParams.get("username");
    return /^https?:$/.test(url.protocol) && username ? { origin: url.origin, username } : null;
  } catch { return null; }
}
export function matchingDevices(clients: Client[], oldUrl: string): Client[] {
  const identity = playlistIdentity(oldUrl);
  if (!identity) return [];
  return clients.filter((client) => client.playlists.some((playlist) => {
    const saved = playlistIdentity(playlist.url);
    return saved?.origin === identity.origin && saved.username === identity.username;
  }));
}

/** Exact source first; alternate DNS is safe only for one saved customer group. */
export function matchingCustomerDevices(clients: Client[], oldUrl: string, sentDeviceIds: string[] = []): Client[] {
  const sent = new Set(sentDeviceIds);
  let anchors = [...matchingDevices(clients, oldUrl), ...clients.filter((client) => sent.has(client.id))];
  if (!anchors.length) {
    const identity = playlistIdentity(oldUrl);
    if (!identity) return [];
    const candidates = clients.filter((client) => client.playlists.some((playlist) => playlistIdentity(playlist.url)?.username === identity.username));
    if (new Set(candidates.map(personKey)).size !== 1) return [];
    anchors = candidates;
  }
  const people = new Set(anchors.map(personKey));
  return clients.filter((client) => people.has(personKey(client)));
}
// Username alone cannot establish the panel host: only use one distinct saved URL,
// and require the reseller to review it before submitting to a destination.
export function savedSourceUrl(clients: Client[], username: string): string | null {
  const urls = [...new Set(clients.flatMap((client) => client.playlists.map((playlist) => playlist.url))
    .filter((url) => playlistIdentity(url)?.username === username))];
  return urls.length === 1 ? urls[0] ?? null : null;
}
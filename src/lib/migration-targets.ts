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

/** Expand verified source devices to the same customer groups used in Clientes. */
export function matchingCustomerDevices(clients: Client[], oldUrl: string, sentDeviceIds: string[] = []): Client[] {
  const sent = new Set(sentDeviceIds);
  const anchors = [...matchingDevices(clients, oldUrl), ...clients.filter((client) => sent.has(client.id))];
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
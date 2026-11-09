export const OWN_DNS_KEY = "uplist.own-dns";
export type OwnDns = { id: string; name: string; url: string };

/** Puts the chosen own DNS (protocol://host:port) in place of the list's server, keeping path, user and password. */
export function swapDns(listUrl: string, dns: string): string {
  const base = dns.trim().replace(/\/+$/, "");
  const m = /^[a-z]+:\/\/[^/?#]+/i.exec(listUrl.trim());
  return m ? base + listUrl.trim().slice(m[0].length) : listUrl;
}

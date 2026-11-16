import { z } from "zod";

export const DEFAULT_OFFICE_BRIDGE_URL = "https://bridge.uplist.site";
export const officeBridgeUrl = z.string().trim().regex(/^https:\/\/(?:bridge\.uplist\.site|[a-z0-9-]+\.trycloudflare\.com)\/?$/, "Use https://bridge.uplist.site ou uma URL HTTPS terminada em .trycloudflare.com, sem caminhos ou parâmetros.").transform((url) => url.replace(/\/$/, ""));
export const officeBridgeInput = z.object({ url: officeBridgeUrl }).strict();

export function officeBridgeLoginUrl(url: string) {
  return `${officeBridgeUrl.parse(url)}/api/login`;
}
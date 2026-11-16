import { z } from "zod";

export const DEFAULT_OFFICE_BRIDGE_URL = "https://fantasy-liked-prediction-sleeping.trycloudflare.com";
export const officeBridgeUrl = z.string().trim().regex(/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/?$/, "Use a URL HTTPS da ponte terminada em .trycloudflare.com, sem caminhos ou parâmetros.").transform((url) => url.replace(/\/$/, ""));
export const officeBridgeInput = z.object({ url: officeBridgeUrl }).strict();

export function officeBridgeLoginUrl(url: string) {
  return `${officeBridgeUrl.parse(url)}/api/login`;
}
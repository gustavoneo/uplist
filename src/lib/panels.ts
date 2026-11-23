import { z } from "zod";

export const PANEL_CATALOG = [
  { id: "progestor", name: "ProGestor", host: "progestor.net", available: true },
  { id: "sigma", name: "Sigma", host: null, available: false },
  { id: "warez", name: "Warez", host: "wmanage.link", available: true },
  { id: "koffice", name: "K-Office", host: null, available: true },
] as const;
// Registration availability is separate from verified adapter capabilities.
export function panelTypeEnabled(engine: string, settings: { area: string; enabled: boolean }[]) {
  const panel = PANEL_CATALOG.find((item) => item.id === engine);
  if (!panel) return false;
  return settings.find((item) => item.area === `panel-type:${engine}`)?.enabled ?? engine !== "koffice";
}
export const panelTypeSettingInput = z.object({
  area: z.enum(["panel-type:sigma", "panel-type:progestor", "panel-type:koffice", "panel-type:warez", "feature:renovacao"]),
  enabled: z.boolean(),
}).strict();
export const panelLoginInput = z
  .object({
    panelId: z.literal("progestor"),
    username: z.string().trim().min(1).max(120),
    password: z.string().min(1).max(256),
  })
  .strict();
export const panelPageInput = z
  .object({ page: z.number().int().min(1).max(100000), search: z.string().trim().max(120) })
  .strict();
export const PANEL_PAGE_SIZE = 25;
export type PanelCustomer = {
  id: string;
  username: string;
  name?: string;
  expires: string;
  screens: string;
  status: string;
  url?: string;
};
export function panelCustomerName(row: Record<string, unknown>): string {
  return ["name", "full_name", "client_name", "customer_name", "nome"].map((key) => row[key])
    .find((value): value is string => typeof value === "string" && !!value.trim())?.trim() ?? "";
}
export const panelMigrationInput = z.object({ url: z.string().trim().url().max(2000) }).strict();
export type PanelMigrationCheck = {
  user: string;
  origin: string;
  screens: number;
  days: number;
  cost: number;
  message: string;
};
export type PanelMigrationResult = {
  id: string;
  user: string;
  cost: number;
  balance: number;
  message: string;
  url?: string;
};

export const panelEngine = z.enum(["sigma", "progestor", "koffice", "warez"]);
export const panelUrl = z
  .string()
  .trim()
  .url()
  .max(300)
  .transform((value, ctx) => {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443") ||
      !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) ||
      /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(host) ||
      /^[\d.]+$/.test(host)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Use o endereço HTTPS público do painel.",
      });
      return z.NEVER;
    }
    return url.origin;
  });
export const panelServerInput = z
  .object({ name: z.string().trim().min(1).max(80), engine: panelEngine, panelUrl })
  .strict();
export const panelConnectionInput = z.object({ connectionId: z.string().uuid() }).strict();
export const panelConnectInput = panelConnectionInput.extend({
  username: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(256),
});
export const panelCustomersInput = panelPageInput.extend({ connectionId: z.string().uuid() });
export const panelServerMigrationInput = panelMigrationInput.extend({
  connectionId: z.string().uuid(),
});
export type PanelServer = {
  id: string;
  name: string;
  engine: z.infer<typeof panelEngine>;
  panel_url: string;
  connected_at: string | null;
  saved_username?: string | undefined;
  has_credentials?: boolean;
};
// Saved addresses are configuration only. Never fetch an unverified address.
export function panelCanConnect(server: { engine: string; panel_url: string }) {
  return (server.engine === "progestor" && server.panel_url === "https://progestor.net")
    || (server.engine === "warez" && server.panel_url === "https://wmanage.link")
    // Office panels use their own domain but always call the fixed gesapioffice.com API.
    || (server.engine === "koffice" && panelUrl.safeParse(server.panel_url).data === server.panel_url);
}

// Experimental browser login is separate from verified server-side adapters.
export const SIGMA_LOGIN_ORIGINS = [
  "https://painelplus.site",
  "https://painelvellaris.top",
  "https://painelx3.digital",
  "https://painelcinehub.top",
] as const;
export function panelCanTrySigma(server: { engine: string; panel_url: string }) {
  // Every Sigma-engine panel shares the same API regardless of its name; the browser calls it directly.
  return server.engine === "sigma" && panelUrl.safeParse(server.panel_url).data === server.panel_url;
}

export function panelConnectionUnavailable(server: { engine: string; panel_url: string }): string | null {
  if (panelCanConnect(server) || panelCanTrySigma(server)) return null;
  return "Este endereço ainda não tem integração com o UpLIST. O cadastro salva apenas o painel; conexão, migração e troca de servidor estão indisponíveis.";
}

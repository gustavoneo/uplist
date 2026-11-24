import { z } from "zod";

export const ADMIN_AREAS = [
  { id: "clientes", path: "/clientes", label: "Clientes" },
  { id: "playlists", path: "/", label: "Carregar Playlists" },
  { id: "troca-dns", path: "/troca-dns", label: "Troca de DNS" },
  { id: "dns-propria", path: "/dns-propria", label: "DNS Própria" },
  { id: "m3u", path: "/m3u", label: "Testes de M3U" },
  { id: "manual-apps", path: "/manual-apps", label: "Ativação Manual" },
  { id: "backups", path: "/backups", label: "Backups" },
  { id: "personalizacao", path: "/personalizacao", label: "Personalização" },
  { id: "painel-x3", path: "/troca-servidor", label: "Troca de Servidor" },
  { id: "migracao", path: "/migracao", label: "Migração" },
  { id: "paineis", path: "/paineis", label: "Painéis" },
  { id: "loja-apps", path: "/loja-apps", label: "Loja de Apps" },
] as const;
/** Areas that stay blocked until the Owner releases them globally or per account. */
export const DEFAULT_OFF_AREAS: readonly string[] = ["migracao", "painel-x3", "loja-apps"];

export const announcementInput = z.object({ id: z.string().uuid().optional(), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(4000), imagePath: z.string().regex(/^[a-z0-9-]+\.(png|jpe?g|webp|gif)$/).nullable().optional(), published: z.boolean() }).strict();
export const areaInput = z.object({ area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis", "loja-apps"]), enabled: z.boolean() }).strict();
export const userFeatureInput = z.object({ userId: z.string().uuid(), area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis", "loja-apps"]), enabled: z.boolean().nullable() }).strict();
export const featureVisitInput = z.object({ area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis", "loja-apps"]) }).strict();
export const usageReportSchema = z.object({
  activeToday: z.number(), active30Days: z.number(), visits30Days: z.number(),
  ranking: z.array(z.object({ area: z.string(), visits: z.number(), users: z.number() })),
  daily: z.array(z.object({ day: z.string(), visits: z.number() })),
  accounts: z.array(z.object({ id: z.string(), customers: z.number(), devices: z.number(), playlists: z.number(), last_used_at: z.string().nullable(), visits: z.number() })),
});

export function assertMaster(role: { role: string } | null, error?: unknown) {
  if (error || role?.role !== "owner") throw new Error("Acesso exclusivo do Owner.");
}

export function areaAvailable(path: string, settings: { area: string; enabled: boolean }[], master: boolean, permissions: { area: string; enabled: boolean }[] = []): boolean {
  if (master) return true;
  if (path === "/renovacao") return settings.some((item) => item.area === "feature:renovacao" && item.enabled) && areaAvailable("/painel-x3", settings, false, permissions);
  if (path === "/troca-servidor" || path === "/painel-x3" || path === "/gerar-teste") {
    const enabled = permissions.find((item) => item.area === "painel-x3")?.enabled ?? settings.find((item) => item.area === "painel-x3")?.enabled ?? false;
    return enabled && areaAvailable("/paineis", settings, false, permissions);
  }
  const area = ADMIN_AREAS.find((item) => item.path === path);
  return !area || (permissions.find((item) => item.area === area.id)?.enabled ?? settings.find((item) => item.area === area.id)?.enabled ?? !DEFAULT_OFF_AREAS.includes(area.id));
}
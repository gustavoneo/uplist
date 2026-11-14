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
] as const;

export const announcementInput = z.object({ id: z.string().uuid().optional(), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(4000), published: z.boolean() }).strict();
export const areaInput = z.object({ area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis"]), enabled: z.boolean() }).strict();
export const userFeatureInput = z.object({ userId: z.string().uuid(), area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis"]), enabled: z.boolean().nullable() }).strict();
export const featureVisitInput = z.object({ area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao", "paineis"]) }).strict();
export const usageReportSchema = z.object({
  activeToday: z.number(), active30Days: z.number(), visits30Days: z.number(),
  ranking: z.array(z.object({ area: z.string(), visits: z.number(), users: z.number() })),
  daily: z.array(z.object({ day: z.string(), visits: z.number() })),
  accounts: z.array(z.object({ id: z.string(), customers: z.number(), devices: z.number(), playlists: z.number(), last_used_at: z.string().nullable(), visits: z.number() })),
});

export function assertMaster(role: { role: string } | null, error?: unknown) {
  if (error || role?.role !== "master") throw new Error("Acesso exclusivo do Master.");
}

export function areaAvailable(path: string, settings: { area: string; enabled: boolean }[], master: boolean, permissions: { area: string; enabled: boolean }[] = []): boolean {
  if (master) return true;
  if (path === "/troca-servidor" || path === "/painel-x3") {
    const enabled = permissions.find((item) => item.area === "painel-x3")?.enabled ?? settings.find((item) => item.area === "painel-x3")?.enabled ?? false;
    return enabled && areaAvailable("/paineis", settings, false, permissions);
  }
  const area = ADMIN_AREAS.find((item) => item.path === path);
  if (area?.id === "paineis") return settings.find((item) => item.area === "paineis")?.enabled !== false && permissions.find((item) => item.area === "paineis")?.enabled === true;
  return !area || (permissions.find((item) => item.area === area.id)?.enabled ?? settings.find((item) => item.area === area.id)?.enabled ?? !["migracao", "painel-x3"].includes(area.id));
}
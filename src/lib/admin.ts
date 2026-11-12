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
  { id: "painel-x3", path: "/painel-x3", label: "Painel X3" },
  { id: "migracao", path: "/migracao", label: "Migração" },
] as const;

export const announcementInput = z.object({ id: z.string().uuid().optional(), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(4000), published: z.boolean() }).strict();
export const areaInput = z.object({ area: z.enum(["clientes", "playlists", "troca-dns", "dns-propria", "m3u", "manual-apps", "backups", "personalizacao", "painel-x3", "migracao"]), enabled: z.boolean() }).strict();

export function assertMaster(role: { role: string } | null, error?: unknown) {
  if (error || role?.role !== "master") throw new Error("Acesso exclusivo do Master.");
}

export function areaAvailable(path: string, settings: { area: string; enabled: boolean }[], master: boolean) {
  if (master) return true;
  const area = ADMIN_AREAS.find((item) => item.path === path);
  return !area || settings.find((item) => item.area === area.id)?.enabled !== false;
}
import { z } from "zod";
import { APP_CATALOG, MANUAL_APPS, findApp } from "./app-catalog";
import { groupClients, type Client } from "./clients";

export const directoryInput = z.object({
  query: z.string().trim().max(100).default(""),
  app: z.string().max(100).default(""),
  page: z.number().int().min(1).default(1),
  pageSize: z.union([z.literal(25), z.literal(50)]).default(25),
});
export type DirectoryInput = z.infer<typeof directoryInput>;
const playlist = z.object({ id: z.string(), name: z.string(), url: z.string(), pin: z.string().nullish(), locked: z.boolean(), status: z.enum(["active", "protected", "expired"]) });
const device = z.object({ id: z.string(), name: z.string(), whatsapp: z.string().nullish(), notes: z.string().nullish(), appId: z.string(), mac: z.string(), key: z.string(), lastAccess: z.number(), playlists: z.array(playlist) });
export const directoryResult = z.object({
  groups: z.array(z.object({ key: z.string(), name: z.string(), whatsapp: z.string().nullish(), apps: z.array(device) })),
  total: z.number(), page: z.number(), pageSize: z.number(), usage: z.object({ people: z.number(), macs: z.number() }),
}).transform((result) => ({ ...result, groups: result.groups.map((group) => ({ ...group, whatsapp: group.whatsapp ?? undefined, apps: group.apps.map((app): Client => ({ ...app, whatsapp: app.whatsapp ?? undefined, notes: app.notes ?? undefined, playlists: app.playlists.map((p) => ({ ...p, pin: p.pin ?? undefined })) })) })) }));

export function directoryAppIds(query: string) {
  const term = query.trim().toLowerCase();
  return term ? [...APP_CATALOG, ...MANUAL_APPS].filter((app) => app.name.toLowerCase().includes(term)).map((app) => app.id) : [];
}

/** Compatibility for accounts explicitly returned to the legacy store. */
export function legacyDirectory(clients: Client[], input: DirectoryInput) {
  const term = input.query.toLowerCase();
  const digits = /^[\d+() .-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  const mac = /^[a-f\d: .-]+$/i.test(term) ? term.replace(/[^a-f\d]/gi, "") : "";
  const all = groupClients(clients);
  const matches = all.filter((g) => (!input.app || g.apps.some((c) => c.appId === input.app)) &&
    (!term || g.name.toLowerCase().includes(term) || (!!digits && (g.whatsapp ?? "").replace(/\D/g, "").includes(digits)) ||
      g.apps.some((c) => c.mac.toLowerCase().includes(term) || (!!mac && c.mac.replace(/[^a-f\d]/gi, "").toLowerCase().includes(mac)) || (findApp(c.appId)?.name.toLowerCase().includes(term) ?? false))));
  const page = Math.min(input.page, Math.max(1, Math.ceil(matches.length / input.pageSize)));
  return { groups: matches.slice((page - 1) * input.pageSize, page * input.pageSize), total: matches.length, page, pageSize: input.pageSize, usage: { people: all.length, macs: clients.length } };
}
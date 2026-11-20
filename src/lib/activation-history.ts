import { z } from "zod";

export const ACTIVATION_HISTORY_KEY = "activation-store-history-v1";
export const activationHistorySchema = z.array(z.object({
  id: z.string(),
  appName: z.string(),
  mac: z.string(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  activatedAt: z.string().datetime({ offset: true }),
  salePrice: z.number().finite().nonnegative(),
  status: z.enum(["activated", "awaiting_activation", "awaiting_payment"]).optional(),
}));
export type ActivationHistoryEntry = z.infer<typeof activationHistorySchema>[number];

export function filterActivationHistory(entries: ActivationHistoryEntry[], search: string, app: string, expiry: string, ascending: boolean, now: number) {
  const query = search.trim().toLocaleLowerCase("pt-BR");
  const digits = query.replace(/\D/g, "");
  return entries.filter((entry) => (!app || entry.appName === app) &&
    (!query || [entry.appName, entry.mac, entry.customerName ?? "", entry.customerPhone ?? ""].some((value) => value.toLocaleLowerCase("pt-BR").includes(query)) || !!digits && /^[\d+()\s-]+$/.test(query) && (entry.customerPhone ?? "").replace(/\D/g, "").includes(digits)) &&
    (expiry === "all" || expiry === "unknown" && entry.expiresAt === undefined || expiry === "lifetime" && entry.expiresAt === null || expiry === "expired" && !!entry.expiresAt && Date.parse(entry.expiresAt) <= now || expiry === "active" && (entry.expiresAt === null || !!entry.expiresAt && Date.parse(entry.expiresAt) > now)))
    .sort((a, b) => (ascending ? 1 : -1) * a.activatedAt.localeCompare(b.activatedAt));
}

export function filterActivationApps<T extends { name: string }>(apps: T[], search: string): T[] {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const query = normalize(search.trim());
  return apps.filter((app) => normalize(app.name).includes(query));
}
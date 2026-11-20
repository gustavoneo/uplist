import { z } from "zod";

export const ACTIVATION_HISTORY_KEY = "activation-store-history-v1";
export const activationHistorySchema = z.array(z.object({
  id: z.string(),
  appName: z.string(),
  mac: z.string(),
  customerName: z.string().optional(),
  activatedAt: z.string().datetime(),
  salePrice: z.number().finite().nonnegative(),
}));
export type ActivationHistoryEntry = z.infer<typeof activationHistorySchema>[number];

export function filterActivationApps<T extends { name: string }>(apps: T[], search: string): T[] {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const query = normalize(search.trim());
  return apps.filter((app) => normalize(app.name).includes(query));
}
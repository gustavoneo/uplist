import { z } from "zod";
import data from "./activation-catalog-data.json";

export const ACTIVATION_STORE_KEY = "activation-store-catalog-v1";
export const activationPreference = z.object({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug), "Aplicativo não encontrado."), enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999) }).strict();
export const activationPreferences = z.array(activationPreference).max(187);
export type ActivationPreference = z.infer<typeof activationPreference>;
export function activationStoreAccess(role: string | undefined) { return role === "owner"; }
export function activationPurchasesEnabled() { return false; }
export function activationCatalog(preferences: ActivationPreference[] = []) {
  return data.map((app) => {
    const saved = preferences.find((row) => row.slug === app.slug);
    return { ...app, ...saved };
  });
}
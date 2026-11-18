import { z } from "zod";
import data from "./activation-catalog-data.json";
import retiredSlugs from "./activation-retired-slugs.json";

export const ACTIVATION_STORE_KEY = "activation-store-catalog-v1";
export const activationPreference = z.object({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug), "Aplicativo não encontrado."), enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999) }).strict();
// Preserve historical settings, but allow new edits only for official apps.
const savedPreference = activationPreference.extend({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug) || retiredSlugs.includes(slug), "Aplicativo não encontrado.") });
export const activationPreferences = z.array(savedPreference).max(data.length + retiredSlugs.length);
export type ActivationPreference = z.infer<typeof activationPreference>;
export function activationStoreAccess(role: string | undefined) { return role === "owner"; }
export function activationPurchasesEnabled() { return false; }
export function activationCatalog(preferences: ActivationPreference[] = []) {
  return data.map((app) => {
    const saved = preferences.find((row) => row.slug === app.slug);
    return { ...app, ...saved };
  });
}
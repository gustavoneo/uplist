import { z } from "zod";
import data from "./activation-catalog-data.json";
import retiredSlugs from "./activation-retired-slugs.json";

export const ACTIVATION_STORE_KEY = "activation-store-catalog-v1";
/** Every official catalog app can be selected; selection does not enable purchases. */
export const ACTIVATION_RELEASED_SLUGS = data.map((app) => app.slug);
export const activationReleased = (slug: string) => (ACTIVATION_RELEASED_SLUGS as readonly string[]).includes(slug);
/** Store audience: customers stay hidden until the Owner explicitly authorizes release. */
export type ActivationAudience = "owner" | "everyone";
export function activationStoreAudience(): ActivationAudience { return "owner"; }
export const activationPreference = z.object({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug), "Aplicativo não encontrado."), enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999), costPrice: z.number().finite().min(0).max(99999).optional() }).strict();
// Preserve historical settings, but allow new edits only for official apps.
const savedPreference = z.object({ enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999), costPrice: z.number().finite().min(0).max(99999).optional() }).strict().extend({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug) || retiredSlugs.includes(slug), "Aplicativo não encontrado.") });
export const activationPreferences = z.array(savedPreference).max(data.length + retiredSlugs.length);
export type ActivationPreference = z.infer<typeof activationPreference>;
export function activationStoreAccess(role: string | undefined) { return role === "owner"; }
export function activationPurchasesEnabled() { return false; }
/** Explicit bulk selection retains existing prices and historical preferences. */
export function selectAllActivationApps(preferences: ActivationPreference[]): ActivationPreference[] {
  const selected = activationCatalog(preferences).map(({ slug, salePrice, costPrice }) => ({ slug, salePrice, costPrice, enabled: true }));
  return [...preferences.filter((row) => !activationReleased(row.slug)), ...selected];
}
export function activationCatalog(preferences: ActivationPreference[] = []) {
  return data.map((app) => {
    const saved = preferences.find((row) => row.slug === app.slug);
    // Only official catalog identities are exposed; saved selections are preserved.
    const released = activationReleased(app.slug);
    return { ...app, ...saved, costPrice: saved?.costPrice ?? app.costPrice, enabled: released && !!saved?.enabled, released };
  });
}
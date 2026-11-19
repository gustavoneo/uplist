import { z } from "zod";
import data from "./activation-catalog-data.json";
import retiredSlugs from "./activation-retired-slugs.json";

export const ACTIVATION_STORE_KEY = "activation-store-catalog-v1";
/** Apps the Owner may currently enable; others stay listed as "Em breve". */
export const ACTIVATION_RELEASED_SLUGS = ["ib-player-pro", "bob-player", "ibo-player", "ibo-player-pro", "fun-play", "playsim"] as const;
export const activationReleased = (slug: string) => (ACTIVATION_RELEASED_SLUGS as readonly string[]).includes(slug);
/** Store audience: customers stay hidden until the Owner explicitly authorizes release. */
export type ActivationAudience = "owner" | "everyone";
export function activationStoreAudience(): ActivationAudience { return "owner"; }
export const activationPreference = z.object({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug), "Aplicativo não encontrado."), enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999), costPrice: z.number().finite().min(0).max(99999).optional() }).strict().refine((row) => !row.enabled || activationReleased(row.slug), { message: "Este aplicativo ainda não está liberado para ativação.", path: ["enabled"] });
// Preserve historical settings, but allow new edits only for official apps.
const savedPreference = z.object({ enabled: z.boolean(), salePrice: z.number().finite().min(0).max(99999), costPrice: z.number().finite().min(0).max(99999).optional() }).strict().extend({ slug: z.string().refine((slug) => data.some((app) => app.slug === slug) || retiredSlugs.includes(slug), "Aplicativo não encontrado.") });
export const activationPreferences = z.array(savedPreference).max(data.length + retiredSlugs.length);
export type ActivationPreference = z.infer<typeof activationPreference>;
export function activationStoreAccess(role: string | undefined) { return role === "owner"; }
export function activationPurchasesEnabled() { return false; }
export function activationCatalog(preferences: ActivationPreference[] = []) {
  return data.map((app) => {
    const saved = preferences.find((row) => row.slug === app.slug);
    // Legacy selections of unreleased apps are kept in storage but not shown as active.
    const released = activationReleased(app.slug);
    return { ...app, ...saved, costPrice: saved?.costPrice ?? app.costPrice, enabled: released && !!saved?.enabled, released };
  });
}
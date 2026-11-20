import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { ACTIVATION_STORE_KEY, activationCatalog, activationPreference, activationPreferences, selectAllActivationApps } from "./activation-store";
import { assertAnyFeature } from "./feature-access";

export const readActivationCatalog = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (result.error) throw new Error("Não foi possível carregar o catálogo.");
  return activationPreferences.parse(result.data?.value ?? []);
});

export const saveActivationPreference = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => activationPreference.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (result.error) throw new Error("Não foi possível ler o catálogo antes de salvar.");
  const rows = activationPreferences.parse(result.data?.value ?? []);
  const next = [...rows.filter((row) => row.slug !== data.slug), data];
  const saved = await context.supabase.from("user_store").upsert({ user_id: context.userId, key: ACTIVATION_STORE_KEY, value: next, updated_at: new Date().toISOString() });
  if (saved.error) throw new Error("Não foi possível salvar o aplicativo.");
  return next;
});
export const selectAllActivationPreferences = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (result.error) throw new Error("Não foi possível ler o catálogo antes de selecionar.");
  const next = selectAllActivationApps(activationPreferences.parse(result.data?.value ?? []));
  const saved = await context.supabase.from("user_store").upsert({ user_id: context.userId, key: ACTIVATION_STORE_KEY, value: next, updated_at: new Date().toISOString() });
  if (saved.error) throw new Error("Não foi possível selecionar todos os aplicativos.");
  return next;
});
/** Released accounts see only the Owner's activated apps and sale prices, never costs. */
export const readActivationStorefront = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAnyFeature(context.supabase, ["loja-apps"]);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const owner = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "owner").maybeSingle();
  if (owner.error || !owner.data) throw new Error("Loja indisponível no momento.");
  const result = await supabaseAdmin.from("user_store").select("value").eq("user_id", owner.data.user_id).eq("key", ACTIVATION_STORE_KEY).maybeSingle();
  if (result.error) throw new Error("Não foi possível carregar a loja.");
  return activationCatalog(activationPreferences.parse(result.data?.value ?? [])).filter((app) => app.enabled).map(({ slug, name, fieldType, salePrice }) => ({ slug, name, fieldType, salePrice }));
});

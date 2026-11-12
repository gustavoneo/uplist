import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function assertAnyFeature(client: SupabaseClient<Database>, areas: string[]) {
  const results = await Promise.all(areas.map((area) => client.rpc("uplist_feature_enabled", { _area: area })));
  if (results.some((result) => result.error)) throw new Error("Não foi possível verificar as permissões.");
  if (!results.some((result) => result.data === true)) throw new Error("Esta função não está liberada para sua conta.");
}
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { ACTIVATION_HISTORY_KEY, activationHistorySchema } from "./activation-history";

/** Read-only preparation: only supplier-verified activations may be recorded in future. */
export const readOwnActivationHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["loja-apps"]);
    const result = await context.supabase.from("user_store").select("value")
      .eq("user_id", context.userId).eq("key", ACTIVATION_HISTORY_KEY).maybeSingle();
    if (result.error) throw new Error("Não foi possível carregar seu histórico de ativações.");
    return activationHistorySchema.parse(result.data?.value ?? []);
  });
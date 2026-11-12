import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { directoryInput, directoryResult, directoryAppIds, legacyDirectory } from "./client-directory";
import { CLIENTS_KEY, type Client } from "./clients";

export const readClientDirectory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => directoryInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAnyFeature(context.supabase, ["clientes"]);
    const { data: profile, error } = await context.supabase.from("profiles").select("migrated_to_relational").eq("id", context.userId).single();
    if (error || !profile) throw new Error("Não foi possível carregar sua conta.");
    if (!profile.migrated_to_relational) {
      const saved = await context.supabase.from("user_store").select("value").eq("user_id", context.userId).eq("key", CLIENTS_KEY).maybeSingle();
      if (saved.error) throw new Error("Não foi possível carregar seus clientes.");
      return legacyDirectory((saved.data?.value ?? []) as unknown as Client[], data);
    }
    const result = await context.supabase.rpc("customer_directory", { _query: data.query, _app_ids: directoryAppIds(data.query), _app: data.app, _page: data.page, _size: data.pageSize });
    if (result.error) throw new Error("Não foi possível carregar seus clientes.");
    return directoryResult.parse(result.data);
  });
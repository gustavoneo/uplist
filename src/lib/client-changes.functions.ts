import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { clientChangesInput } from "./client-changes";

export const applyClientChanges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clientChangesInput.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("apply_client_changes", { _changes: data.changes });
    if (error) throw new Error(error.message);
  });
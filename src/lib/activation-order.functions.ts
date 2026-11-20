import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const hideActivationOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), kind: z.enum(["sale", "supplier"]) }).strict().parse(input))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("activation_hide_order", { _id: data.id, _kind: data.kind });
    if (result.error) throw new Error("Não foi possível remover o pedido do histórico.");
    return { removed: true };
  });
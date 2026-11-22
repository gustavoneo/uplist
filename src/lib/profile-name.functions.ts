import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanProfileName } from "./profile-name";

/** Saves the caller's own name in account metadata and fills their Master-facing name only when it is still empty. */
export const saveOwnName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ name: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const name = cleanProfileName(data.name);
    if (!name) throw new Error("Informe seu nome.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: au, error } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (error || !au.user) throw new Error("Não foi possível salvar. Tente novamente.");
    const up = await supabaseAdmin.auth.admin.updateUserById(context.userId, { user_metadata: { ...(au.user.user_metadata ?? {}), full_name: name } });
    if (up.error) throw new Error("Não foi possível salvar. Tente novamente.");
    await supabaseAdmin.from("reseller_accounts").update({ display_name: name }).eq("reseller_id", context.userId).is("display_name", null);
    return { ok: true };
  });

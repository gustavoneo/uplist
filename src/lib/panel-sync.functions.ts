import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { panelConnectionInput } from "./panels";
import { panelHealthSchema } from "./panel-sync";
import { reserveSync, synchronizePanelAccount, assertPanelLoginAvailable } from "./panel-sync.server";
import { assertAnyFeature } from "./feature-access";
import { z } from "zod";

export const beginPanelSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => (await reserveSync(context, data.connectionId)).claim);

export const preparePanelLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertPanelLoginAvailable(context, data.connectionId);
    return { allowed: true };
  });

export const syncPanelAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => synchronizePanelAccount(context, data.connectionId));

export const finishPanelSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.extend({ claimId: z.string().uuid(), health: panelHealthSchema }).strict().parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const server = await context.supabase.from("panel_servers").select("engine").eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (server.error || !server.data || !["sigma", "koffice"].includes(server.data.engine)) throw new Error("Conexão não encontrada.");
    // Browser reports are display-only; they never set the lock or license/permission state.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("panel_sync_state").update({ health: data.health })
      .eq("user_id", context.userId).eq("connection_id", data.connectionId).eq("claim_id", data.claimId).select("connection_id");
    if (result.error || !result.data?.length) throw new Error("Esta sincronização já foi substituída.");
    return { saved: true };
  });
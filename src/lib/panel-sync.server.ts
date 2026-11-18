import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertAnyFeature } from "./feature-access";
import { panelCanConnect, panelCanTrySigma } from "./panels";
import { panelSyncClaimSchema } from "./panel-sync";
import { syncCountdown, syncRemainingSeconds } from "./panel-sync";
import { openSession } from "./panel-session.server";
import { readProgestorAccount } from "./progestor.server";
import { withProgestorRecovery } from "./progestor-recovery.server";
import { readWarezAccount } from "./warez.server";
import type { PanelHealth } from "./panel-recovery";

export type SyncContext = { supabase: SupabaseClient<Database>; userId: string };
export async function assertPanelLoginAvailable(context: SyncContext, id: string) {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const state = await context.supabase.from("panel_sync_state").select("next_sync_at").eq("user_id", context.userId).eq("connection_id", id).maybeSingle();
  if (state.error) throw new Error("Não foi possível verificar o intervalo de sincronização.");
  const remaining = syncRemainingSeconds(state.data?.next_sync_at ?? undefined);
  if (remaining > 0) throw new Error(`Aguarde ${syncCountdown(remaining)} antes de conectar novamente.`);
}
export async function reserveSync(context: SyncContext, id: string) {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const result = await context.supabase.from("panel_servers").select("id,engine,panel_url,session_ciphertext,session_binding")
    .eq("user_id", context.userId).eq("id", id).maybeSingle();
  if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
  if (!panelCanConnect(result.data) && !panelCanTrySigma(result.data)) throw new Error("Conexão indisponível.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const claim = await supabaseAdmin.rpc("reserve_panel_sync", { _owner: context.userId, _connection: id });
  if (claim.error) throw new Error("Não foi possível verificar o intervalo de sincronização.");
  return { server: result.data, claim: panelSyncClaimSchema.parse(claim.data), admin: supabaseAdmin };
}
export async function synchronizePanelAccount(context: SyncContext, id: string): Promise<PanelHealth> {
  const { server, claim, admin } = await reserveSync(context, id);
  if (!claim.allowed) return { ...(claim.health ?? { status: "unavailable", message: "Sincronização em andamento. Aguarde o contador." }), nextSyncAt: claim.nextSyncAt };
  let health: PanelHealth;
  try {
    if (server.engine !== "progestor" && server.engine !== "warez") throw new Error("Consulte este painel pelo navegador.");
    const binding = `${id}:${server.engine}:${server.panel_url}`;
    if (!server.session_ciphertext || !server.session_binding || (server.session_binding !== binding && server.session_binding !== "progestor")) throw new Error("Conecte sua conta novamente.");
    const session = openSession(server.session_ciphertext, context.userId, server.session_binding);
    const account = server.engine === "warez" ? await readWarezAccount(session)
      : await withProgestorRecovery(context, id, session, readProgestorAccount);
    health = { status: "active", ...account, checkedAt: new Date().toISOString() };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível consultar o painel.";
    health = { status: /Sessão não aceita ou expirada|Conecte sua conta (?:neste servidor|novamente)/i.test(message) ? "expired" : "unavailable", message, checkedAt: new Date().toISOString() };
  }
  const saved = await admin.from("panel_sync_state").update({ health }).eq("user_id", context.userId).eq("connection_id", id).eq("claim_id", claim.claimId ?? "");
  if (saved.error) throw new Error("Não foi possível salvar o resultado da sincronização.");
  return { ...health, nextSyncAt: claim.nextSyncAt };
}
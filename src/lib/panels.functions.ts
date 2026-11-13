import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { panelLoginInput, panelMigrationInput, panelPageInput } from "./panels";
import { checkProgestorMigration, importProgestorMigration, loginProgestor, readProgestor } from "./progestor.server";
import { openSession, sealSession } from "./panel-session.server";

export const getPanelConnection = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const result = await context.supabase.from("panel_connections").select("panel_id,connected_at").eq("user_id", context.userId).eq("panel_id", "progestor").maybeSingle();
  if (result.error) throw new Error("Não foi possível carregar a conexão.");
  return result.data;
});
export const connectPanel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((data) => panelLoginInput.parse(data)).handler(async ({ context, data }) => {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const session = await loginProgestor(data.username, data.password);
  const result = await context.supabase.from("panel_connections").upsert({ user_id: context.userId, panel_id: "progestor", session_ciphertext: sealSession(session, context.userId), connected_at: new Date().toISOString() }, { onConflict: "user_id,panel_id" });
  if (result.error) throw new Error("Login confirmado, mas não foi possível salvar a conexão.");
  return { connected: true };
});
export const disconnectPanel = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const result = await context.supabase.from("panel_connections").delete().eq("user_id", context.userId).eq("panel_id", "progestor");
  if (result.error) throw new Error("Não foi possível desconectar.");
  return { connected: false };
});
async function progestorSession(context: { supabase: any; userId: string }) {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const result = await context.supabase.from("panel_connections").select("session_ciphertext").eq("user_id", context.userId).eq("panel_id", "progestor").maybeSingle();
  if (result.error || !result.data) throw new Error("Conecte sua conta do ProGestor.");
  let session: string;
  try { session = openSession(result.data.session_ciphertext, context.userId); }
  catch { throw new Error("Conecte sua conta novamente."); }
  return session;
}
export const getPanelCustomers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((data) => panelPageInput.parse(data)).handler(async ({ context, data }) => readProgestor(await progestorSession(context), data.page, data.search));
export const checkPanelMigration = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((data) => panelMigrationInput.parse(data)).handler(async ({ context, data }) => checkProgestorMigration(await progestorSession(context), data.url));
export const importPanelMigration = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((data) => panelMigrationInput.parse(data)).handler(async ({ context, data }) => importProgestorMigration(await progestorSession(context), data.url));
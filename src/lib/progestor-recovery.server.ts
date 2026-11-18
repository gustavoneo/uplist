import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loginProgestor, ProgestorSessionExpiredError } from "./progestor.server";
import { openSession, sealSession } from "./panel-session.server";

/** Only a positively rejected read may renew authentication; writes never enter this helper. */
export async function withProgestorRecovery<T>(context: { supabase: SupabaseClient<Database>; userId: string }, id: string, session: string, read: (session: string) => Promise<T>): Promise<T> {
  try { return await read(session); }
  catch (error) {
    if (!(error instanceof ProgestorSessionExpiredError)) throw error;
    const server = await context.supabase.from("panel_servers").select("id,engine,panel_url,session_ciphertext,session_binding").eq("user_id", context.userId).eq("id", id).maybeSingle();
    if (server.error || !server.data || server.data.engine !== "progestor" || server.data.panel_url !== "https://progestor.net") throw error;
    const binding = `${id}:progestor:https://progestor.net`;
    // Another request may already have replaced this session: reuse it without another login.
    if (server.data.session_ciphertext && server.data.session_binding === binding) {
      const latest = openSession(server.data.session_ciphertext, context.userId, binding);
      if (latest !== session) return read(latest);
    }
    const credentials = await context.supabase.from("panel_credentials").select("username,password_ciphertext").eq("user_id", context.userId).eq("connection_id", id).maybeSingle();
    if (credentials.error || !credentials.data) throw error;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reservation = await supabaseAdmin.rpc("reserve_panel_sync", { _owner: context.userId, _connection: id, _recovery: true });
    if (reservation.error || !reservation.data || typeof reservation.data !== "object" || Array.isArray(reservation.data) || reservation.data["allowed"] !== true) throw error;
    const password = openSession(credentials.data.password_ciphertext, context.userId, `credentials:${binding}`);
    const renewed = await loginProgestor(credentials.data.username, password, false);
    const saved = await context.supabase.from("panel_servers").update({ session_ciphertext: sealSession(renewed, context.userId, binding), session_binding: binding })
      .eq("user_id", context.userId).eq("id", id).eq("session_ciphertext", server.data.session_ciphertext ?? "").select("id");
    if (saved.error || !saved.data?.length) throw new Error("A conexão mudou durante a recuperação. Aguarde a próxima sincronização.");
    return read(renewed);
  }
}
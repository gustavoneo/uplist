import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertAnyFeature } from "./feature-access";
import {
  panelServerInput,
  panelConnectionInput,
  panelConnectInput,
  panelCustomersInput,
  panelServerMigrationInput,
  panelCanConnect,
  panelCanTrySigma,
  type PanelServer,
} from "./panels";
import {
  checkProgestorMigration,
  importProgestorMigration,
  loginProgestor,
  readProgestor,
} from "./progestor.server";
import { openSession, sealSession } from "./panel-session.server";

type Context = { supabase: SupabaseClient<Database>; userId: string };
export const getPanelConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PanelServer[]> => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase
      .from("panel_servers")
      .select("id,name,engine,panel_url,connected_at")
      .eq("user_id", context.userId)
      .order("created_at");
    if (result.error) throw new Error("Não foi possível carregar as conexões.");
    return (result.data ?? []).map((row) => ({
      ...row,
      engine: panelServerInput.shape.engine.parse(row.engine),
    }));
  });
export const addPanelServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase
      .from("panel_servers")
      .insert({
        user_id: context.userId,
        name: data.name,
        engine: data.engine,
        panel_url: data.panelUrl,
      })
      .select("id")
      .single();
    if (result.error) throw new Error("Não foi possível cadastrar o servidor.");
    return result.data;
  });
// Return only an authorized fixed origin; browser credentials never enter this function.
export const prepareSigmaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase.from("panel_servers")
      .select("id,engine,panel_url")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
    if (!panelCanTrySigma(result.data)) throw new Error("Este endereço Sigma ainda não foi habilitado para tentativa de conexão.");
    return { connectionId: result.data.id, origin: result.data.panel_url };
  });
export const prepareSigmaMigration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    await assertAnyFeature(context.supabase, ["migracao"]);
    const result = await context.supabase.from("panel_servers").select("id,engine,panel_url")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
    if (!panelCanTrySigma(result.data)) throw new Error("Migração indisponível para este endereço Sigma.");
    return { connectionId: result.data.id, origin: result.data.panel_url };
  });
export const prepareSigmaServerChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    await assertAnyFeature(context.supabase, ["painel-x3"]);
    const result = await context.supabase.from("panel_servers").select("id,engine,panel_url")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
    if (!panelCanTrySigma(result.data)) throw new Error("Troca indisponível para este endereço Sigma.");
    return { connectionId: result.data.id, origin: result.data.panel_url };
  });
async function ownedServer(context: Context, id: string) {
  await assertAnyFeature(context.supabase, ["paineis"]);
  const result = await context.supabase
    .from("panel_servers")
    .select("id,engine,panel_url,session_ciphertext,session_binding")
    .eq("user_id", context.userId)
    .eq("id", id)
    .maybeSingle();
  if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
  if (!panelCanConnect(result.data))
    throw new Error("Conexão deste tipo de painel ou endereço ainda não está disponível.");
  return result.data;
}
export const connectPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectInput.parse(data))
  .handler(async ({ context, data }) => {
    const server = await ownedServer(context, data.connectionId);
    const session = await loginProgestor(data.username, data.password);
    const binding = `${server.id}:${server.engine}:${server.panel_url}`;
    const result = await context.supabase
      .from("panel_servers")
      .update({
        session_ciphertext: sealSession(session, context.userId, binding),
        session_binding: binding,
        connected_at: new Date().toISOString(),
      })
      .eq("user_id", context.userId)
      .eq("id", server.id);
    if (result.error) throw new Error("Login confirmado, mas não foi possível salvar a conexão.");
    return { connected: true };
  });
export const disconnectPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase
      .from("panel_servers")
      .update({ session_ciphertext: null, session_binding: null, connected_at: null })
      .eq("user_id", context.userId)
      .eq("id", data.connectionId);
    if (result.error) throw new Error("Não foi possível desconectar.");
    return { connected: false };
  });
export const removePanelServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase
      .from("panel_servers")
      .delete()
      .eq("user_id", context.userId)
      .eq("id", data.connectionId);
    if (result.error) throw new Error("Não foi possível remover o servidor.");
    return { removed: true };
  });
async function progestorSession(context: Context, id: string) {
  const server = await ownedServer(context, id);
  if (!server.session_ciphertext || !server.session_binding)
    throw new Error("Conecte sua conta neste servidor.");
  const binding = `${server.id}:${server.engine}:${server.panel_url}`;
  if (server.session_binding !== binding && server.session_binding !== "progestor")
    throw new Error("Conecte sua conta novamente.");
  try {
    return openSession(server.session_ciphertext, context.userId, server.session_binding);
  } catch {
    throw new Error("Conecte sua conta novamente.");
  }
}
export const getPanelCustomers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelCustomersInput.parse(data))
  .handler(async ({ context, data }) =>
    readProgestor(await progestorSession(context, data.connectionId), data.page, data.search),
  );
export const checkPanelMigration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerMigrationInput.parse(data))
  .handler(async ({ context, data }) =>
    checkProgestorMigration(await progestorSession(context, data.connectionId), data.url),
  );
export const importPanelMigration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerMigrationInput.parse(data))
  .handler(async ({ context, data }) =>
    importProgestorMigration(await progestorSession(context, data.connectionId), data.url),
  );

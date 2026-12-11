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
  panelTypeEnabled,
  type PanelServer,
} from "./panels";
import {
  checkProgestorMigration,
  importProgestorMigration,
  loginProgestor,
  readProgestor,
  readProgestorAccount,
} from "./progestor.server";
import { createWarezTrialLine, loginWarez, readWarez, readWarezAccount, readWarezTrialPackages } from "./warez.server";
import { warezTrialInput } from "./panel-trial";
import { kofficeSessionSchema } from "./koffice-browser";
import { DEFAULT_OFFICE_BRIDGE_URL, officeBridgeUrl } from "./office-bridge";
import { z } from "zod";
import { openSession, sealSession } from "./panel-session.server";
import { synchronizePanelAccount, assertPanelLoginAvailable } from "./panel-sync.server";
import { withProgestorRecovery } from "./progestor-recovery.server";
import { sigmaSessionSchema } from "./panel-session-storage";
import type { SigmaSession } from "./sigma-browser";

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
    const credentials = await context.supabase.from("panel_credentials")
      .select("connection_id,username").eq("user_id", context.userId);
    if (credentials.error) throw new Error("Não foi possível carregar as credenciais salvas.");
    return (result.data ?? []).map((row) => ({
      ...row,
      engine: panelServerInput.shape.engine.parse(row.engine),
      saved_username: credentials.data?.find((credential) => credential.connection_id === row.id)?.username,
      has_credentials: credentials.data?.some((credential) => credential.connection_id === row.id) ?? false,
    }));
  });
export const addPanelServer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const settings = await context.supabase.from("admin_area_settings").select("area,enabled");
    if (settings.error) throw new Error("Não foi possível verificar os tipos de painel disponíveis.");
    if (!panelTypeEnabled(data.engine, settings.data ?? []))
      throw new Error("O cadastro deste tipo de painel está desativado pelo Master.");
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
// Validation is performed directly in the browser after preflight. This endpoint
// stores only a private session; it never sends the token to a provider or relay.
export const saveSigmaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.extend({ session: sigmaSessionSchema.extend({ username: z.string().min(1).max(160) }).strict() }).strict().parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const server = await context.supabase.from("panel_servers").select("id,engine,panel_url")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (server.error || !server.data) throw new Error("Servidor não encontrado na sua conta.");
    if (!panelCanTrySigma(server.data)) throw new Error("Este servidor não é Sigma.");
    const binding = `${server.data.id}:sigma:${server.data.panel_url}`;
    const result = await context.supabase.from("panel_servers").update({
      session_ciphertext: sealSession(JSON.stringify(data.session), context.userId, binding),
      session_binding: binding, connected_at: new Date().toISOString(),
    }).eq("user_id", context.userId).eq("id", server.data.id).select("id").maybeSingle();
    if (result.error || !result.data) throw new Error("Token confirmado, mas não foi possível salvar na conta. Tente novamente.");
    return { saved: true };
  });

export const getSavedSigmaConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const rows = await context.supabase.from("panel_servers")
      .select("id,engine,panel_url,session_ciphertext,session_binding")
      .eq("user_id", context.userId).eq("engine", "sigma").order("created_at").limit(1000);
    if (rows.error) throw new Error("Não foi possível recuperar as conexões Sigma da sua conta.");
    const sessions: Record<string, SigmaSession> = {};
    for (const row of rows.data ?? []) {
      const binding = `${row.id}:sigma:${row.panel_url}`;
      if (!panelCanTrySigma(row) || !row.session_ciphertext || row.session_binding !== binding) continue;
      try {
        sessions[row.id] = sigmaSessionSchema.parse(JSON.parse(openSession(row.session_ciphertext, context.userId, binding)));
      } catch { /* Isolate invalid ciphertext; never expose it or clear other connections. */ }
    }
    // Null binding predates cloud Sigma saving: preserve browser-only sessions.
    // Explicit disconnects carry a marker so other devices discard synced copies.
    return { sessions, connectionIds: (rows.data ?? []).filter((row) => row.session_binding !== null).map((row) => row.id) };
  });
export const connectPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectInput.parse(data))
  .handler(async ({ context, data }) => {
    const server = await ownedServer(context, data.connectionId);
    if (server.engine === "koffice") throw new Error("Conecte o painel Office pelo navegador.");
    await assertPanelLoginAvailable(context, data.connectionId);
    const session = server.engine === "warez" ? await loginWarez(data.username, data.password)
      : await loginProgestor(data.username, data.password);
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
    await storeCredentials(context, server, data.username, data.password);
    return { connected: true };
  });
async function storeCredentials(context: Context, server: { id: string; engine: string; panel_url: string }, username: string, password: string) {
  const result = await context.supabase.from("panel_credentials").upsert({
    connection_id: server.id,
    user_id: context.userId,
    username,
    password_ciphertext: sealSession(password, context.userId, `credentials:${server.id}:${server.engine}:${server.panel_url}`),
    updated_at: new Date().toISOString(),
  }, { onConflict: "connection_id" });
  if (result.error) throw new Error("Conexão confirmada, mas não foi possível salvar a senha protegida.");
}
export const saveSigmaCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const result = await context.supabase.from("panel_servers").select("id,engine,panel_url")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (result.error || !result.data) throw new Error("Servidor não encontrado na sua conta.");
    if (!panelCanTrySigma(result.data)) throw new Error("Conexão indisponível para este endereço.");
    await storeCredentials(context, result.data, data.username, data.password);
    return { saved: true };
  });
export const disconnectPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    await assertAnyFeature(context.supabase, ["paineis"]);
    const server = await context.supabase.from("panel_servers").select("engine")
      .eq("user_id", context.userId).eq("id", data.connectionId).maybeSingle();
    if (server.error) throw new Error("Não foi possível desconectar.");
    const result = await context.supabase
      .from("panel_servers")
      .update({ session_ciphertext: null, session_binding: server.data?.engine === "sigma" ? "sigma-disconnected" : null, connected_at: null })
      .eq("user_id", context.userId)
      .eq("id", data.connectionId);
    if (result.error) throw new Error("Não foi possível desconectar.");
    const credentials = await context.supabase.from("panel_credentials").delete()
      .eq("user_id", context.userId).eq("connection_id", data.connectionId);
    if (credentials.error) throw new Error("Conexão encerrada, mas não foi possível apagar a senha salva.");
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
    return { engine: server.engine, session: openSession(server.session_ciphertext, context.userId, server.session_binding) };
  } catch {
    throw new Error("Conecte sua conta novamente.");
  }
}
// Office reads must never fall back to cloud requests (the provider rejects them).
function panelRead<A, B>(s: { engine: string; session: string }, warez: (session: string) => Promise<A>, progestor: (session: string) => Promise<B>) {
  if (s.engine === "koffice") throw new Error("Consulte o painel Office pelo navegador.");
  return s.engine === "warez" ? warez(s.session) : progestor(s.session);
}
export const prepareKofficeConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.extend({ migration: z.boolean().optional() }).parse(data))
  .handler(async ({ context, data }) => {
    if (data.migration) await assertAnyFeature(context.supabase, ["migracao"]);
    const server = await ownedServer(context, data.connectionId);
    if (server.engine !== "koffice") throw new Error("Este servidor não é Office.");
    let session: string | null = null;
    if (server.session_ciphertext && server.session_binding) {
      const binding = `${server.id}:${server.engine}:${server.panel_url}`;
      if (server.session_binding !== binding) throw new Error("Conecte sua conta novamente.");
      try {
        const parsed = kofficeSessionSchema.parse(JSON.parse(openSession(server.session_ciphertext, context.userId, binding)));
        if (parsed.origin !== server.panel_url) throw new Error("invalid origin");
        session = JSON.stringify(parsed);
      } catch { throw new Error("Conecte sua conta novamente."); }
    }
    const bridge = await context.supabase.from("admin_system_settings").select("value").eq("key", "office_bridge_url").maybeSingle();
    if (bridge.error) throw new Error("Não foi possível carregar a URL da ponte Office.");
    return { origin: server.panel_url, session, bridgeUrl: officeBridgeUrl.parse(bridge.data?.value ?? DEFAULT_OFFICE_BRIDGE_URL) };
  });
export const saveKofficeConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectInput.extend({ session: z.string().min(1).max(32000) }).strict().parse(data))
  .handler(async ({ context, data }) => {
    const server = await ownedServer(context, data.connectionId);
    if (server.engine !== "koffice") throw new Error("Este servidor não é Office.");
    const parsed = kofficeSessionSchema.parse(JSON.parse(data.session));
    if (parsed.origin !== server.panel_url) throw new Error("A sessão não corresponde a este servidor.");
    const binding = `${server.id}:${server.engine}:${server.panel_url}`;
    const result = await context.supabase.from("panel_servers").update({
      session_ciphertext: sealSession(JSON.stringify(parsed), context.userId, binding),
      session_binding: binding, connected_at: new Date().toISOString(),
    }).eq("user_id", context.userId).eq("id", server.id);
    if (result.error) throw new Error("Não foi possível salvar a conexão Office.");
    await storeCredentials(context, server, data.username, data.password);
    return { connected: true };
  });
// Warez is read-only in UpLIST: it can be a migration source but never receives imports.
function progestorOnly(s: { engine: string; session: string }) {
  if (s.engine !== "progestor") throw new Error("Este painel é somente leitura no UpLIST e não recebe migrações.");
  return s.session;
}
export const getPanelAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    const health = await synchronizePanelAccount(context, data.connectionId);
    if (health.status !== "active" || health.total === undefined) throw new Error(health.message ?? "Aguarde a próxima sincronização.");
    return { total: health.total, ...(health.balance !== undefined ? { balance: health.balance } : {}), ...(health.username ? { username: health.username } : {}) };
  });
export const getPanelCustomers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelCustomersInput.parse(data))
  .handler(async ({ context, data }) => {
    const session = await progestorSession(context, data.connectionId);
    return panelRead(session, (s) => readWarez(s, data.page, data.search),
      (s) => withProgestorRecovery(context, data.connectionId, s, (renewed) => readProgestor(renewed, data.page, data.search)));
  });
export const checkPanelMigration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerMigrationInput.parse(data))
  .handler(async ({ context, data }) =>
    checkProgestorMigration(progestorOnly(await progestorSession(context, data.connectionId)), data.url),
  );
export const importPanelMigration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelServerMigrationInput.parse(data))
  .handler(async ({ context, data }) =>
    importProgestorMigration(progestorOnly(await progestorSession(context, data.connectionId)), data.url),
  );

// Gerar Teste (K-Office / Warez): same painel-x3 permission as Sigma tests, owner-bound sessions only.
async function trialServer(context: Context, id: string, engine: "warez" | "koffice" | "progestor") {
  await assertAnyFeature(context.supabase, ["paineis"]);
  await assertAnyFeature(context.supabase, ["painel-x3"]);
  const s = await progestorSession(context, id);
  if (s.engine !== engine) throw new Error("Este painel não corresponde ao tipo escolhido.");
  return s.session;
}
export const listWarezTrialPackages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => readWarezTrialPackages(await trialServer(context, data.connectionId, "warez")));
export const createWarezTrial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => warezTrialInput.parse(data))
  // Never retried: the panel may already have created the test.
  .handler(async ({ context, data }) => createWarezTrialLine(await trialServer(context, data.connectionId, "warez"), data.packageId, data.hours, data.notes));
export const prepareKofficeTrial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  .handler(async ({ context, data }) => {
    const session = await trialServer(context, data.connectionId, "koffice");
    const parsed = kofficeSessionSchema.safeParse((() => { try { return JSON.parse(session); } catch { return null; } })());
    if (!parsed.success) throw new Error("Conecte sua conta novamente.");
    return { session: JSON.stringify(parsed.data) };
  });
export const createProgestorTrial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => panelConnectionInput.parse(data))
  // Never retried: the panel may already have created the test.
  .handler(async ({ context, data }) => {
    const { createProgestorFastTrial } = await import("./progestor.server");
    const { extra: _e, clientId: _c, ...r } = await createProgestorFastTrial(await trialServer(context, data.connectionId, "progestor"));
    return r;
  });

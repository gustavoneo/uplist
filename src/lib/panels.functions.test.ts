import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  allowed: false,
  settings: [] as { area: string; enabled: boolean }[],
  settingsError: null as unknown,
  from: vi.fn(),
  rpc: vi.fn(),
  login: vi.fn(),
  read: vi.fn(),
  account: vi.fn(),
  check: vi.fn(),
  migrate: vi.fn(),
  open: vi.fn(),
  seal: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (input: unknown) => input;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => {
        validate = fn;
        return builder;
      },
      handler:
        (fn: (args: unknown) => unknown) =>
        (args: { data?: unknown } = {}) =>
          fn({
            data: validate(args.data),
            context: { userId: "owner-a", supabase: { from: m.from, rpc: m.rpc } },
          }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./progestor.server", () => ({
  loginProgestor: m.login,
  readProgestor: m.read,
  readProgestorAccount: m.account,
  checkProgestorMigration: m.check,
  importProgestorMigration: m.migrate,
}));
vi.mock("./panel-session.server", () => ({ openSession: m.open, sealSession: m.seal }));
vi.mock("./panel-sync.server", () => ({ assertPanelLoginAvailable: async () => {}, synchronizePanelAccount: async (context: { supabase: unknown; userId: string }, id: string) => {
  const { assertAnyFeature } = await import("./feature-access");
  await assertAnyFeature(context.supabase as Parameters<typeof assertAnyFeature>[0], ["paineis"]);
  const q = m.from("panel_servers").select("id").eq("user_id", context.userId).eq("id", id);
  const result = await q.maybeSingle();
  if (!result.data) throw new Error("Servidor não encontrado");
  const binding = `${id}:progestor:https://progestor.net`;
  if (result.data.session_binding !== binding) throw new Error("Conecte sua conta novamente");
  return { status: "active", ...await m.account(m.open(result.data.session_ciphertext, context.userId, binding)) };
} }));
import {
  connectPanel,
  disconnectPanel,
  getPanelConnection,
  getPanelCustomers,
  getPanelAccount,
  addPanelServer,
  removePanelServer,
  checkPanelMigration,
  importPanelMigration,
  prepareSigmaConnection,
  prepareSigmaMigration,
  prepareSigmaServerChange,
  saveSigmaCredentials,
  prepareKofficeConnection,
  saveKofficeConnection,
  saveSigmaConnection,
  getSavedSigmaConnections,
} from "./panels.functions";
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.clearAllMocks();
  m.allowed = false;
  m.settings = [];
  m.settingsError = null;
  m.rpc.mockImplementation(async () => ({ data: m.allowed, error: null }));
});
it("denies every operation before database/provider access", async () => {
  const calls = [
    () => getSavedSigmaConnections(),
    () => saveSigmaConnection({ data: { connectionId: id, session: { token: "synthetic", balance: "5", username: "user" } } }),
    () => prepareKofficeConnection({ data: { connectionId: id } }),
    () => saveKofficeConnection({ data: { connectionId: id, username: "u", password: "p", session: "{}" } }),
    () => getPanelAccount({ data: { connectionId: id } }),
    () => prepareSigmaServerChange({ data: { connectionId: id } }),
    () => prepareSigmaMigration({ data: { connectionId: id } }),
    () => prepareSigmaConnection({ data: { connectionId: id } }),
    () => saveSigmaCredentials({ data: { connectionId: id, username: "test", password: "test" } }),
    () => getPanelConnection(),
    () => disconnectPanel({ data: { connectionId: id } }),
    () => removePanelServer({ data: { connectionId: id } }),
    () => getPanelCustomers({ data: { connectionId: id, page: 1, search: "" } }),
    () => connectPanel({ data: { connectionId: id, username: "test", password: "test" } }),
    () =>
      addPanelServer({
        data: { name: "SlimPlus", engine: "sigma", panelUrl: "https://painelplus.site" },
      }),
    () => checkPanelMigration({ data: { connectionId: id, url: "https://example.com/get.php" } }),
    () => importPanelMigration({ data: { connectionId: id, url: "https://example.com/get.php" } }),
  ];
  for (const call of calls) await expect(call()).rejects.toThrow("não está liberada");
  expect(m.from).not.toHaveBeenCalled();
  expect(m.login).not.toHaveBeenCalled();
  expect(m.account).not.toHaveBeenCalled();
  expect(m.migrate).not.toHaveBeenCalled();
});
function query(data: unknown) {
  const q = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    insert: vi.fn(),
    upsert: vi.fn(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data, error: null }).then(resolve),
  };
  for (const key of ["select", "eq", "update", "delete", "insert", "upsert", "limit"] as const)
    q[key].mockReturnValue(q);
  q.order.mockReturnValue(q);
  for (const key of ["single", "maybeSingle"] as const)
    q[key].mockResolvedValue({ data, error: null });
  m.from.mockImplementation((table: string) => table === "admin_area_settings"
    ? { select: async () => ({ data: m.settings, error: m.settingsError }) }
    : q);
  return q;
}
it("reads account credits using only the authorized owner-bound session", async () => {
  m.allowed = true;
  const binding = `${id}:progestor:https://progestor.net`;
  const q = query({ id, engine: "progestor", panel_url: "https://progestor.net", session_ciphertext: "cipher", session_binding: binding });
  m.open.mockReturnValue("synthetic-session");
  m.account.mockResolvedValue({ total: 12, balance: "9.52" });
  expect(await getPanelAccount({ data: { connectionId: id } })).toEqual({ total: 12, balance: "9.52" });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.open).toHaveBeenCalledWith("cipher", "owner-a", binding);
  expect(m.account).toHaveBeenCalledExactlyOnceWith("synthetic-session");
  expect(m.login).not.toHaveBeenCalled();
});
it("blocks account reads when the connection belongs to another owner or has an invalid binding", async () => {
  m.allowed = true;
  query(null);
  await expect(getPanelAccount({ data: { connectionId: id } })).rejects.toThrow("não encontrado");
  query({ id, engine: "progestor", panel_url: "https://progestor.net", session_ciphertext: "cipher", session_binding: "other-connection" });
  await expect(getPanelAccount({ data: { connectionId: id } })).rejects.toThrow("Conecte sua conta novamente");
  expect(m.account).not.toHaveBeenCalled();
});
it("lists multiple named servers scoped to owner without ciphertext", async () => {
  m.allowed = true;
  const rows = [
    {
      id,
      name: "SlimPlus",
      engine: "sigma",
      panel_url: "https://painelplus.site",
      connected_at: null,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "X3",
      engine: "sigma",
      panel_url: "https://painelx3.digital",
      connected_at: null,
    },
  ];
  const q = query(rows);
  expect(await getPanelConnection()).toEqual(rows.map((row) => ({ ...row, saved_username: undefined, has_credentials: false })));
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.select).toHaveBeenCalledWith("id,name,engine,panel_url,connected_at");
});
it("rejects unavailable adapters before any provider login", async () => {
  m.allowed = true;
  query({ id, engine: "sigma", panel_url: "https://painelplus.site" });
  await expect(
    connectPanel({ data: { connectionId: id, username: "test", password: "test" } }),
  ).rejects.toThrow("ainda não está disponível");
  expect(m.login).not.toHaveBeenCalled();
});
it("checks both owner and selected ID before a paid migration and never retries", async () => {
  m.allowed = true;
  const q = query({
    id,
    engine: "progestor",
    panel_url: "https://progestor.net",
    session_ciphertext: "cipher",
    session_binding: "progestor",
  });
  m.open.mockReturnValue("session");
  m.migrate.mockRejectedValue(new Error("uncertain delivery"));
  await expect(
    importPanelMigration({ data: { connectionId: id, url: "https://example.com/get.php" } }),
  ).rejects.toThrow("uncertain delivery");
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.migrate).toHaveBeenCalledTimes(1);
  expect(m.migrate).toHaveBeenCalledWith("session", "https://example.com/get.php");
});
it("disconnect only clears the selected server", async () => {
  m.allowed = true;
  const q = query(null);
  await disconnectPanel({ data: { connectionId: id } });
  expect(q.update).toHaveBeenCalledWith({
    session_ciphertext: null,
    session_binding: null,
    connected_at: null,
  });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.from).toHaveBeenCalledWith("panel_credentials");
  expect(q.delete).toHaveBeenCalledTimes(1);
  expect(q.eq).toHaveBeenCalledWith("connection_id", id);
});
it("adds repeated panel engines with separate insert records rather than a one-engine upsert", async () => {
  m.allowed = true;
  const q = query({ id });
  for (const name of ["SlimPlus", "Vellaris"])
    await addPanelServer({ data: { name, engine: "sigma", panelUrl: "https://painelplus.site" } });
  expect(q.insert).toHaveBeenCalledTimes(2);
  expect(q.insert).toHaveBeenCalledWith({
    user_id: "owner-a",
    name: "SlimPlus",
    engine: "sigma",
    panel_url: "https://painelplus.site",
  });
  expect(q.insert).toHaveBeenCalledWith({
    user_id: "owner-a",
    name: "Vellaris",
    engine: "sigma",
    panel_url: "https://painelplus.site",
  });
});
it("Koffice is disabled by default before any server insertion", async () => {
  m.allowed = true;
  const q = query({ id });
  await expect(addPanelServer({ data: { name: "Koffice", engine: "koffice", panelUrl: "https://panel.example.com" } })).rejects.toThrow("desativado pelo Master");
  expect(q.insert).not.toHaveBeenCalled();
});
it("Master-enabled Koffice can be registered and uses only its own adapter", async () => {
  m.allowed = true;
  m.settings = [{ area: "panel-type:koffice", enabled: true }];
  const q = query({ id, engine: "koffice", panel_url: "https://panel.example.com" });
  await addPanelServer({ data: { name: "Koffice", engine: "koffice", panelUrl: "https://panel.example.com" } });
  expect(q.insert).toHaveBeenCalledWith({ user_id: "owner-a", name: "Koffice", engine: "koffice", panel_url: "https://panel.example.com" });
  expect(m.login).not.toHaveBeenCalled();
});
it("disabled Sigma and ProGestor reject new registrations", async () => {
  m.allowed = true;
  m.settings = [{ area: "panel-type:sigma", enabled: false }, { area: "panel-type:progestor", enabled: false }];
  const q = query({ id });
  for (const engine of ["sigma", "progestor"] as const) {
    await expect(addPanelServer({ data: { name: engine, engine, panelUrl: "https://progestor.net" } })).rejects.toThrow("desativado pelo Master");
  }
  expect(q.insert).not.toHaveBeenCalled();
});
it("failed availability reads never insert a server", async () => {
  m.allowed = true;
  m.settingsError = new Error("offline");
  const q = query({ id });
  await expect(addPanelServer({ data: { name: "ProStreaming", engine: "progestor", panelUrl: "https://progestor.net" } })).rejects.toThrow("verificar os tipos");
  expect(q.insert).not.toHaveBeenCalled();
});
it("Sigma preparation checks the owner and connection ID and never reads credentials", async () => {
  m.allowed = true;
  const q = query({ id, engine: "sigma", panel_url: "https://painelplus.site" });
  expect(await prepareSigmaConnection({ data: { connectionId: id } })).toEqual({ connectionId: id, origin: "https://painelplus.site" });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(q.select).toHaveBeenCalledWith("id,engine,panel_url");
  expect(q.update).not.toHaveBeenCalled();
});
it("Sigma preparation accepts any Sigma panel address, rejects other engines and missing owner rows", async () => {
  m.allowed = true;
  query({ id, engine: "sigma", panel_url: "https://painelslimplus.com" });
  expect(await prepareSigmaConnection({ data: { connectionId: id } })).toEqual({ connectionId: id, origin: "https://painelslimplus.com" });
  query({ id, engine: "koffice", panel_url: "https://painelslimplus.com" });
  await expect(prepareSigmaConnection({ data: { connectionId: id } })).rejects.toThrow("não foi habilitado");
  query(null);
  await expect(prepareSigmaConnection({ data: { connectionId: id } })).rejects.toThrow("não encontrado");
});
it("Sigma migration requires both feature grants and an owner-bound connection", async () => {
  m.allowed = true;
  const q = query({ id, engine: "sigma", panel_url: "https://painelvellaris.top" });
  expect(await prepareSigmaMigration({ data: { connectionId: id } })).toEqual({ connectionId: id, origin: "https://painelvellaris.top" });
  expect(m.rpc).toHaveBeenCalledWith("uplist_feature_enabled", { _area: "paineis" });
  expect(m.rpc).toHaveBeenCalledWith("uplist_feature_enabled", { _area: "migracao" });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  m.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null });
  q.maybeSingle.mockClear();
  await expect(prepareSigmaMigration({ data: { connectionId: id } })).rejects.toThrow("não está liberada");
  expect(q.maybeSingle).not.toHaveBeenCalled();
});
it("server change preflight uses its separate permission and owner-bound connection", async () => {
  m.rpc.mockImplementation(async (_fn, args) => ({ data: ["paineis", "painel-x3"].includes(args._area), error: null }));
  const q = query({ id, engine: "sigma", panel_url: "https://painelplus.site" });
  expect(await prepareSigmaServerChange({ data: { connectionId: id } })).toEqual({ connectionId: id, origin: "https://painelplus.site" });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.rpc).not.toHaveBeenCalledWith("uplist_feature_enabled", { _area: "migracao" });
});
it("revoked server-change permission denies preflight before connection reads despite migration access", async () => {
  m.rpc.mockImplementation(async (_fn, args) => ({ data: args._area !== "painel-x3", error: null }));
  await expect(prepareSigmaServerChange({ data: { connectionId: id } })).rejects.toThrow("não está liberada");
  expect(m.from).not.toHaveBeenCalled();
});
it("stores Sigma password ciphertext for the authorized owner and connection without returning the password", async () => {
  m.allowed = true;
  const q = query({ id, engine: "sigma", panel_url: "https://painelx3.digital" });
  m.seal.mockReturnValue("encrypted-value");
  const result = await saveSigmaCredentials({ data: { connectionId: id, username: "recargaspro", password: "synthetic-password" } });
  expect(result).toEqual({ saved: true });
  expect(m.seal).toHaveBeenCalledWith("synthetic-password", "owner-a", `credentials:${id}:sigma:https://painelx3.digital`);
  expect(q.upsert).toHaveBeenCalledWith(expect.objectContaining({ connection_id: id, user_id: "owner-a", username: "recargaspro", password_ciphertext: "encrypted-value" }), { onConflict: "connection_id" });
  expect(JSON.stringify(q.upsert.mock.calls)).not.toContain("synthetic-password");
});
it("rejects missing owned connections before saving credentials", async () => {
  m.allowed = true;
  const q = query(null);
  await expect(saveSigmaCredentials({ data: { connectionId: id, username: "test", password: "synthetic-password" } })).rejects.toThrow("não encontrado");
  expect(q.upsert).not.toHaveBeenCalled();
});
it("saves ProGestor credentials only after the provider confirms login", async () => {
  m.allowed = true;
  const q = query({ id, engine: "progestor", panel_url: "https://progestor.net" });
  m.login.mockRejectedValueOnce(new Error("rejected"));
  await expect(connectPanel({ data: { connectionId: id, username: "test", password: "synthetic-password" } })).rejects.toThrow("rejected");
  expect(q.upsert).not.toHaveBeenCalled();
  m.login.mockResolvedValueOnce("session");
  m.seal.mockReturnValue("encrypted-value");
  expect(await connectPanel({ data: { connectionId: id, username: "test", password: "synthetic-password" } })).toEqual({ connected: true });
  expect(q.upsert).toHaveBeenCalledTimes(1);
});

it("Office preflight restores only the owner and instance-bound session without provider calls", async () => {
  m.allowed = true;
  const binding = `${id}:koffice:https://searchdefense.top`;
  const q = query({ id, engine: "koffice", panel_url: "https://searchdefense.top", session_ciphertext: "cipher", session_binding: binding });
  const session = JSON.stringify({ token: "token-1234567890", crypt: "crypt", origin: "https://searchdefense.top" });
  m.open.mockReturnValue(session);
  expect(await prepareKofficeConnection({ data: { connectionId: id, migration: true } })).toEqual({ origin: "https://searchdefense.top", session, bridgeUrl: "https://bridge.uplist.site" });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.open).toHaveBeenCalledWith("cipher", "owner-a", binding);
  expect(m.rpc).toHaveBeenCalledWith("uplist_feature_enabled", { _area: "migracao" });
  expect(m.login).not.toHaveBeenCalled();
});
it("Office preflight reads the latest Master URL on every connection attempt", async () => {
  m.allowed = true;
  const q = query({ id, engine: "koffice", panel_url: "https://searchdefense.top" });
  let url = "https://first.trycloudflare.com";
  const bridge = { select: () => bridge, eq: () => bridge, maybeSingle: async () => ({ data: { value: url }, error: null }) };
  m.from.mockImplementation((table: string) => table === "admin_system_settings" ? bridge : q);
  expect((await prepareKofficeConnection({ data: { connectionId: id } })).bridgeUrl).toBe("https://first.trycloudflare.com");
  url = "https://replacement.trycloudflare.com";
  expect((await prepareKofficeConnection({ data: { connectionId: id } })).bridgeUrl).toBe("https://replacement.trycloudflare.com");
});
it("Office migration reads require migration access before exposing a session", async () => {
  m.rpc.mockImplementation(async (_fn, args) => ({ data: args._area !== "migracao", error: null }));
  await expect(prepareKofficeConnection({ data: { connectionId: id, migration: true } })).rejects.toThrow("não está liberada");
  expect(m.from).not.toHaveBeenCalled();
});
it("Office saves encrypted credentials/session only to its owner and never trusts another origin", async () => {
  m.allowed = true;
  const q = query({ id, engine: "koffice", panel_url: "https://searchdefense.top" });
  const data = { connectionId: id, username: "u", password: "synthetic-password", session: JSON.stringify({ token: "token-1234567890", crypt: "crypt", origin: "https://other.example" }) };
  await expect(saveKofficeConnection({ data })).rejects.toThrow("não corresponde");
  expect(q.update).not.toHaveBeenCalled();
  data.session = JSON.stringify({ token: "token-1234567890", crypt: "crypt", origin: "https://searchdefense.top" });
  m.seal.mockReturnValue("cipher");
  expect(await saveKofficeConnection({ data })).toEqual({ connected: true });
  expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ session_ciphertext: "cipher", session_binding: `${id}:koffice:https://searchdefense.top` }));
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(m.seal).toHaveBeenCalledWith("synthetic-password", "owner-a", `credentials:${id}:koffice:https://searchdefense.top`);
  expect(m.login).not.toHaveBeenCalled();
});
it("Office never uses cloud login or cloud customer fetches as fallback", async () => {
  m.allowed = true;
  query({ id, engine: "koffice", panel_url: "https://searchdefense.top", session_ciphertext: "cipher", session_binding: `${id}:koffice:https://searchdefense.top` });
  m.open.mockReturnValue("session");
  await expect(connectPanel({ data: { connectionId: id, username: "u", password: "p" } })).rejects.toThrow("pelo navegador");
  await expect(getPanelCustomers({ data: { connectionId: id, page: 1, search: "" } })).rejects.toThrow("pelo navegador");
  expect(m.login).not.toHaveBeenCalled();
  expect(m.read).not.toHaveBeenCalled();
});
it("saves Sigma sessions only as owner and connection bound ciphertext", async () => {
  m.allowed = true;
  const q = query({ id, engine: "sigma", panel_url: "https://painelx3.digital" });
  m.seal.mockReturnValue("synthetic-cipher");
  const session = { token: "synthetic-token", balance: "5", username: "user" };
  expect(await saveSigmaConnection({ data: { connectionId: id, session } })).toEqual({ saved: true });
  expect(m.seal).toHaveBeenCalledWith(JSON.stringify(session), "owner-a", `${id}:sigma:https://painelx3.digital`);
  expect(q.update).toHaveBeenCalledWith(expect.objectContaining({ session_ciphertext: "synthetic-cipher", session_binding: `${id}:sigma:https://painelx3.digital` }));
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("id", id);
  expect(JSON.stringify(q.update.mock.calls)).not.toContain("synthetic-token");
  expect(m.login).not.toHaveBeenCalled();
});
it("rejects missing connections and other engines before saving a Sigma session", async () => {
  m.allowed = true;
  const data = { connectionId: id, session: { token: "synthetic", balance: "5", username: "user" } };
  const q = query(null);
  await expect(saveSigmaConnection({ data })).rejects.toThrow("não encontrado");
  expect(q.update).not.toHaveBeenCalled();
  const office = query({ id, engine: "koffice", panel_url: "https://searchdefense.top" });
  await expect(saveSigmaConnection({ data })).rejects.toThrow("não é Sigma");
  expect(office.update).not.toHaveBeenCalled();
});
it("restores owner scoped Sigma sessions and isolates corrupt or mismatched bindings", async () => {
  m.allowed = true;
  const session = { token: "synthetic-token", balance: "5", username: "user" };
  const rows = [
    { id, engine: "sigma", panel_url: "https://painelx3.digital", session_ciphertext: "cipher", session_binding: `${id}:sigma:https://painelx3.digital` },
    { id: "wrong", engine: "sigma", panel_url: "https://other.site", session_ciphertext: "cipher", session_binding: `${id}:sigma:https://painelx3.digital` },
    { id: "corrupt", engine: "sigma", panel_url: "https://other.site", session_ciphertext: "bad", session_binding: "corrupt:sigma:https://other.site" },
  ];
  const q = query(rows);
  m.open.mockImplementation((cipher: string) => { if (cipher === "bad") throw new Error("bad"); return JSON.stringify(session); });
  expect(await getSavedSigmaConnections()).toEqual({ sessions: { [id]: session }, connectionIds: [id, "wrong", "corrupt"] });
  expect(q.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.eq).toHaveBeenCalledWith("engine", "sigma");
  expect(m.open).toHaveBeenCalledWith("cipher", "owner-a", `${id}:sigma:https://painelx3.digital`);
  expect(q.limit).toHaveBeenCalledWith(1000);
});
it("preserves legacy browser-only connections but clears explicitly disconnected synced copies", async () => {
  m.allowed = true;
  const q = query({ engine: "sigma" });
  await disconnectPanel({ data: { connectionId: id } });
  expect(q.update).toHaveBeenCalledWith({ session_ciphertext: null, session_binding: "sigma-disconnected", connected_at: null });
  query([
    { id: "legacy", engine: "sigma", panel_url: "https://panel.site", session_ciphertext: null, session_binding: null },
    { id, engine: "sigma", panel_url: "https://panel.site", session_ciphertext: null, session_binding: "sigma-disconnected" },
  ]);
  expect(await getSavedSigmaConnections()).toEqual({ sessions: {}, connectionIds: [id] });
});

import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Cable,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { PANEL_CATALOG, panelServerInput, panelTypeEnabled, panelConnectionUnavailable, type PanelServer } from "@/lib/panels";
import { connectSigmaWithToken, loginSigma, readSigma, SigmaSessionExpiredError } from "@/lib/sigma-browser";
import {
  addPanelServer,
  connectPanel,
  disconnectPanel,
  removePanelServer,
  getPanelConnection,
  getPanelCustomers,
  prepareSigmaConnection,
  saveSigmaCredentials,
  saveSigmaConnection,
  prepareKofficeConnection,
  saveKofficeConnection,
} from "@/lib/panels.functions";
import { getAdminAccess } from "@/lib/admin.functions";
import { loginKoffice, readKoffice } from "@/lib/koffice-browser";
import { SigmaMigration } from "@/components/SigmaMigration";
import { areaAvailable } from "@/lib/admin";
import { usePanelSessions } from "@/components/PanelSessions";
import { usePanelRecovery } from "@/components/PanelConnectionRecovery";
import { PanelServerCard } from "@/components/PanelServerCard";
import { preparePanelLogin } from "@/lib/panel-sync.functions";
const connectionOptions = (userId: string) =>
  queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() });
export const Route = createFileRoute("/_authenticated/paineis")({
  head: () => ({
    meta: [
      { title: "Painéis conectados — UpLIST" },
      { name: "description", content: "Conexões individuais com painéis de servidores no UpLIST." },
      { property: "og:title", content: "Painéis conectados — UpLIST" },
      { property: "og:description", content: "Gerencie suas conexões de painéis de servidores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const access = await getAdminAccess();
    if (areaAvailable("/paineis", access.settings, access.master, access.permissions))
      await context.queryClient.ensureQueryData(connectionOptions(context.user.id));
  },
  component: PanelsPage,
});
function PanelsPage() {
  const { master, permissions, settings } = useAdministrativeAccess();
  const { user } = Route.useRouteContext();
  if (!areaAvailable("/paineis", settings, master, permissions)) return null;
  return <Panels key={user.id} />;
}
function Panels() {
  const { user } = Route.useRouteContext();
  const access = useAdministrativeAccess();
  const enabledPanels = PANEL_CATALOG.filter((panel) => panelTypeEnabled(panel.id, access.settings));
  const canMigrate = areaAvailable("/migracao", access.settings, access.master, access.permissions);
  const [sigmaMigrationId, setSigmaMigrationId] = useState("");
  const connection = useSuspenseQuery(connectionOptions(user.id));
  const add = useServerFn(addPanelServer),
    login = useServerFn(connectPanel),
    saveSigma = useServerFn(saveSigmaCredentials),
    saveSigmaToken = useServerFn(saveSigmaConnection),
    disconnect = useServerFn(disconnectPanel),
    remove = useServerFn(removePanelServer),
    read = useServerFn(getPanelCustomers),
    prepareSigma = useServerFn(prepareSigmaConnection),
    prepareOffice = useServerFn(prepareKofficeConnection),
    saveOffice = useServerFn(saveKofficeConnection);
  const { sessions: sigmaSessions, setSessions: setSigmaSessions } = usePanelSessions();
  const { health, remaining, refresh, paused, togglePause } = usePanelRecovery();
  const prepareLogin = useServerFn(preparePanelLogin);
  const [adding, setAdding] = useState(false),
    [selected, setSelected] = useState<PanelServer | null>(null),
    [removing, setRemoving] = useState<PanelServer | null>(null);
  const [name, setName] = useState(""),
    [engine, setEngine] = useState<PanelServer["engine"]>("progestor"),
    [panelUrl, setPanelUrl] = useState("");
  const registration = panelServerInput.safeParse({ name: name || "Servidor", engine, panelUrl });
  const registrationWarning = registration.success ? panelConnectionUnavailable({ engine, panel_url: registration.data.panelUrl }) : null;
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [directory, setDirectory] = useState<Awaited<ReturnType<typeof getPanelCustomers>> | null>(
    null,
  );
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  };
  const load = (page: number) => {
    if (selected)
      void run(async () => {
        if (selected.engine === "sigma") {
          const session = sigmaSessions[selected.id];
          if (!session) throw new Error("Conecte sua conta neste servidor.");
          const authorized = await prepareSigma({ data: { connectionId: selected.id } });
          try { setDirectory(await readSigma(authorized.origin, session.token, page, search)); }
          catch (error) {
            if (error instanceof SigmaSessionExpiredError) setSigmaSessions((previous) => { const next = { ...previous }; delete next[selected.id]; return next; });
            setDirectory(null);
            throw error;
          }
        } else if (selected.engine === "koffice") {
          const authorized = await prepareOffice({ data: { connectionId: selected.id } });
          if (!authorized.session) throw new Error("Conecte sua conta neste servidor.");
          setDirectory(await readKoffice(authorized.session, page, search));
        } else setDirectory(await read({ data: { connectionId: selected.id, page, search } }));
      });
  };
  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <div className="flex items-center gap-3">
          <Cable className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-black">Painéis</h1>
        </div>
        <Button
          onClick={() => {
            setAdding(true);
            setEngine(enabledPanels[0]?.id ?? "progestor");
            setPanelUrl("");
            setError("");
          }}
          disabled={!enabledPanels.length}
        >
          <Plus className="h-4 w-4" />
          Adicionar servidor
        </Button>
      </header>
      {connection.data.some((server) => server.engine === "sigma") && (
        <details className="group border-y border-primary/30 bg-primary/5">
          <summary className="cursor-pointer px-4 py-4 font-bold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">Como conseguir o token dos painéis Sigma</summary>
          <div className="space-y-3 border-t px-4 py-4 text-sm leading-relaxed">
            <ol className="list-decimal space-y-3 pl-5 text-foreground marker:font-bold marker:text-primary">
              <li><strong>Entre no site do painel que deseja conectar.</strong> Use o ícone de abrir painel no card correspondente, faça login e conclua a verificação humana.</li>
              <li><strong>Já conectado, pressione F12 no computador.</strong> Se não abrir, use Ctrl + Shift + I (no Mac: ⌘ + ⌥ + I).</li>
              <li><strong>Abra Application (Aplicativo).</strong> Na lateral, abra Local Storage (Armazenamento local) e clique no endereço do seu painel. Se a aba não aparecer, procure no menu ».</li>
              <li><strong>Procure a linha token ou auth_token.</strong> Dê dois cliques no valor e copie com Ctrl + C. Copie somente o valor, sem aspas nem a palavra Bearer.</li>
              <li><strong>Volte ao UpLIST e cole em Token da sessão no card desse painel.</strong> Clique em Conectar conta e confira o usuário da conexão. Repita para cada painel Sigma que quiser conectar.</li>
            </ol>
            <p className="border-t pt-3 font-semibold text-warning">Não copie cap-token: esse código é da verificação humana, não é o token da sua conta.</p>
            <p className="text-muted-foreground"><strong>Não encontrou a linha?</strong> Abra Network (Rede), entre novamente no painel e clique na requisição auth/login. Em Response (Resposta), copie o valor de token ou data.token.</p>
            <p className="text-muted-foreground"><strong>Está no celular?</strong> Conecte uma vez pelo computador. Depois, entre na mesma conta UpLIST no celular: a conexão Sigma será recuperada automaticamente.</p>
            <p className="text-muted-foreground">O token fica salvo com proteção na sua conta para usar no computador e no celular enquanto o painel aceitar a sessão. Ao expirar ou ser revogado, conecte com outro token. Desconectar remove o token salvo na conta. Não compartilhe: ele dá acesso ao painel.</p>
            <p className="text-muted-foreground">O token não remove bloqueios de rede ou da Cloudflare. Se o painel recusar a consulta, solicite ao administrador um endereço autorizado para integração.</p>
          </div>
        </details>
      )}
      {!connection.data.length && (
        <p className="py-8 text-muted-foreground">Nenhum servidor cadastrado.</p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {connection.data.map((server) => (
          <PanelServerCard key={server.id} server={server} session={sigmaSessions[server.id]} health={health[server.id]} busy={busy}
            syncPaused={paused[server.id] ?? false} syncRemaining={remaining[server.id] ?? 0} onToggleSync={() => togglePause(server.id)}
            onConnectToken={async (token) => {
              setBusy(true); setError("");
              try {
                await prepareLogin({ data: { connectionId: server.id } });
                const authorized = await prepareSigma({ data: { connectionId: server.id } });
                const session = await connectSigmaWithToken(authorized.origin, token);
                await saveSigmaToken({ data: { connectionId: server.id, session: { ...session, username: session.username ?? "" } } });
                setSigmaSessions((previous) => ({ ...previous, [server.id]: session }));
                await connection.refetch();
              } finally { setBusy(false); }
              await refresh(server.id);
            }}
            onConnect={async (username, password) => {
              setBusy(true); setError("");
              try {
                await prepareLogin({ data: { connectionId: server.id } });
                if (server.engine === "sigma") {
                  const authorized = await prepareSigma({ data: { connectionId: server.id } });
                  const session = await loginSigma(authorized.origin, username, password);
                  setSigmaSessions((previous) => ({ ...previous, [server.id]: session }));
                  await saveSigma({ data: { connectionId: server.id, username, password } });
                  await connection.refetch();
                } else if (server.engine === "koffice") {
                  const authorized = await prepareOffice({ data: { connectionId: server.id } });
                  const session = await loginKoffice(authorized.origin, username, password, authorized.bridgeUrl);
                  await saveOffice({ data: { connectionId: server.id, username, password, session } });
                  await connection.refetch();
                } else {
                  await login({ data: { connectionId: server.id, username, password } });
                  await connection.refetch();
                }
              } finally { setBusy(false); }
              await refresh(server.id);
            }}
            onRefresh={() => { void refresh(server.id); }}
            onOpen={() => {
              setSelected(server); setSigmaMigrationId("");
              setDirectory(null); setSearch(""); setError("");
            }}
            onDisconnect={() => void run(async () => {
              await disconnect({ data: { connectionId: server.id } });
              setSigmaSessions((previous) => { const next = { ...previous }; delete next[server.id]; return next; });
              await connection.refetch();
            })}
            onRemove={() => { setRemoving(server); setError(""); }}
          />
        ))}
      </div>
      {error && !adding && !selected && !removing && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Dialog
        open={adding}
        onOpenChange={(open) => {
          if (!busy) setAdding(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar servidor</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const parsed = panelServerInput.safeParse({ name, engine, panelUrl });
                if (!panelTypeEnabled(engine, access.settings)) throw new Error("O cadastro deste tipo de painel está desativado pelo Master.");
                if (!parsed.success)
                  throw new Error(parsed.error.issues[0]?.message ?? "Confira os campos.");
                await add({ data: parsed.data });
                await connection.refetch();
                setAdding(false);
                setName("");
              });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="server-name">Nome do servidor</Label>
              <Input
                id="server-name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <div className="space-y-2">
              <Label>Tipo de painel</Label>
              <Select
                value={engine}
                onValueChange={(value) => {
                  const next = panelServerInput.shape.engine.parse(value);
                  setEngine(next);
                  setPanelUrl(next === "warez" ? "https://wmanage.link" : "");
                }}
                disabled={busy}
              >
                <SelectTrigger aria-label="Tipo de painel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {enabledPanels.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="server-url">URL do painel</Label>
              <Input
                id="server-url"
                type="url"
                value={panelUrl}
                maxLength={300}
                onChange={(e) => setPanelUrl(e.target.value)}
                placeholder="https://painel.exemplo.com"
                required
                disabled={busy}
              />
            </div>
            {registrationWarning && <p role="status" className="text-sm text-warning">{registrationWarning}</p>}
            {engine === "koffice" && (
              <p className="text-sm text-muted-foreground">
                Informe o endereço do seu painel Office (ex.: https://searchdefense.top). Leitura de créditos e clientes; o painel não recebe migrações.
              </p>
            )}
            {engine === "sigma" && <p className="text-sm text-muted-foreground">Login experimental para os endereços cadastrados de SlimPlus, Vellaris, X3 e CineHUB; outros endereços aguardam validação.</p>}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || !panelTypeEnabled(engine, access.settings)}>
              {busy ? "Salvando…" : "Salvar servidor"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setSelected(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              {(selected.connected_at || sigmaSessions[selected.id]) && health[selected.id]?.status !== "expired" && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-success">{selected.engine === "sigma" ? `Conexão salva${sigmaSessions[selected.id]?.balance ? ` · ${sigmaSessions[selected.id]?.balance} créditos` : ""}` : "Conta conectada"}</span>
                    {(selected.engine === "progestor" || selected.engine === "warez" || selected.engine === "koffice") && <Button variant="outline" asChild>
                      <Link to="/migracao">Migração</Link>
                    </Button>}
                    {selected.engine === "sigma" && canMigrate && <Button variant="outline" disabled={busy} onClick={() => setSigmaMigrationId(selected.id)}>Migração</Button>}
                  </div>
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      load(1);
                    }}
                  >
                    <Input
                      aria-label="Buscar no servidor"
                      placeholder="Buscar usuário ou nome"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <Button type="submit" disabled={busy}>
                      <Search className="h-4 w-4" />
                      Buscar
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Atualizar clientes"
                      disabled={busy}
                      onClick={() => load(directory?.page ?? 1)}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </form>
                  {directory && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm text-muted-foreground">
                          {directory.total} clientes
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            aria-label="Página anterior"
                            disabled={busy || directory.page <= 1}
                            onClick={() => load(directory.page - 1)}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <span>
                            {directory.page} / {directory.pages}
                          </span>
                          <Button
                            size="icon"
                            variant="outline"
                            aria-label="Próxima página"
                            disabled={busy || directory.page >= directory.pages}
                            onClick={() => load(directory.page + 1)}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b text-muted-foreground">
                            <tr>
                              <th className="p-2">Usuário</th>
                              <th className="p-2">Vencimento</th>
                              <th className="p-2">Telas</th>
                              <th className="p-2">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {directory.customers.map((c) => (
                              <tr key={c.id} className="border-b">
                                <td className="p-2">{c.username}</td>
                                <td className="p-2">{c.expires || "—"}</td>
                                <td className="p-2">{c.screens || "—"}</td>
                                <td className="p-2">{c.status || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!directory.customers.length && (
                          <p className="py-4 text-muted-foreground">Nenhum cliente encontrado.</p>
                        )}
                      </div>
                    </>
                  )}
                  {selected.engine === "sigma" && canMigrate && sigmaMigrationId === selected.id && (() => {
                    const session = sigmaSessions[selected.id];
                    return session ? <SigmaMigration key={`${user.id}:${selected.id}`} connectionId={selected.id} connectionName={selected.name} session={session} /> : null;
                  })()}
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover {removing?.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Os clientes no painel não serão apagados.</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (removing)
                  void run(async () => {
                    await remove({ data: { connectionId: removing.id } });
                    setSigmaSessions((previous) => { const next = { ...previous }; delete next[removing.id]; return next; });
                    await connection.refetch();
                    setRemoving(null);
                  });
              }}
            >
              Remover servidor
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

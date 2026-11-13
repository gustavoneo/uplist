import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Cable,
  Server,
  Plus,
  Search,
  Unplug,
  Trash2,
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
import { PANEL_CATALOG, panelCanConnect, panelCanTrySigma, panelServerInput, type PanelServer } from "@/lib/panels";
import { loginSigma, readSigma, SigmaSessionExpiredError } from "@/lib/sigma-browser";
import {
  addPanelServer,
  connectPanel,
  disconnectPanel,
  removePanelServer,
  getPanelConnection,
  getPanelCustomers,
  prepareSigmaConnection,
} from "@/lib/panels.functions";
import { getAdminAccess } from "@/lib/admin.functions";
import { SigmaMigration } from "@/components/SigmaMigration";
import { areaAvailable } from "@/lib/admin";
import { usePanelSessions } from "@/components/PanelSessions";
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
    if (access.master || access.permissions.some((p) => p.area === "paineis" && p.enabled))
      await context.queryClient.ensureQueryData(connectionOptions(context.user.id));
  },
  component: PanelsPage,
});
function PanelsPage() {
  const { master, permissions } = useAdministrativeAccess();
  const { user } = Route.useRouteContext();
  if (!master && !permissions.some((p) => p.area === "paineis" && p.enabled)) return null;
  return <Panels key={user.id} />;
}
function Panels() {
  const { user } = Route.useRouteContext();
  const access = useAdministrativeAccess();
  const canMigrate = areaAvailable("/migracao", access.settings, access.master, access.permissions);
  const [sigmaMigrationId, setSigmaMigrationId] = useState("");
  const connection = useSuspenseQuery(connectionOptions(user.id));
  const add = useServerFn(addPanelServer),
    login = useServerFn(connectPanel),
    disconnect = useServerFn(disconnectPanel),
    remove = useServerFn(removePanelServer),
    read = useServerFn(getPanelCustomers),
    prepareSigma = useServerFn(prepareSigmaConnection);
  const { sessions: sigmaSessions, setSessions: setSigmaSessions } = usePanelSessions();
  const [adding, setAdding] = useState(false),
    [selected, setSelected] = useState<PanelServer | null>(null),
    [removing, setRemoving] = useState<PanelServer | null>(null);
  const [name, setName] = useState(""),
    [engine, setEngine] = useState<PanelServer["engine"]>("progestor"),
    [panelUrl, setPanelUrl] = useState("");
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [search, setSearch] = useState("");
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
        } else setDirectory(await read({ data: { connectionId: selected.id, page, search } }));
      });
  };
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <div className="flex items-center gap-3">
          <Cable className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-black">Painéis</h1>
        </div>
        <Button
          onClick={() => {
            setAdding(true);
            setPanelUrl("");
            setError("");
          }}
        >
          <Plus className="h-4 w-4" />
          Adicionar servidor
        </Button>
      </header>
      {!connection.data.length && (
        <p className="py-8 text-muted-foreground">Nenhum servidor cadastrado.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {connection.data.map((server) => (
          <article key={server.id} className="min-w-0 space-y-4 rounded-lg border bg-card p-5">
            <div className="flex items-start gap-3">
              <Server className="h-6 w-6 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="break-words text-lg font-bold">{server.name}</h2>
                <span className="text-xs text-muted-foreground">
                  {PANEL_CATALOG.find((p) => p.id === server.engine)?.name}
                </span>
              </div>
            </div>
            <p className="break-all text-sm text-muted-foreground">{server.panel_url}</p>
            <p
              className={`text-sm ${server.connected_at || sigmaSessions[server.id] ? "text-success" : "text-muted-foreground"}`}
            >
              {sigmaSessions[server.id] ? "Conexão salva" : server.connected_at
                ? `Conectado · ${new Date(server.connected_at).toLocaleDateString("pt-BR")}`
                : panelCanConnect(server)
                  ? "Desconectado"
                  : panelCanTrySigma(server) ? "Login experimental" : "Conexão em preparação"}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={busy || (!panelCanConnect(server) && !panelCanTrySigma(server))}
                onClick={() => {
                  setSelected(server);
                  setSigmaMigrationId("");
                  setUsername("");
                  setPassword("");
                  setDirectory(null);
                  setSearch("");
                  setError("");
                }}
              >
                {server.connected_at ? (
                  <Search className="h-4 w-4" />
                ) : (
                  <Cable className="h-4 w-4" />
                )}
                {server.connected_at || sigmaSessions[server.id] ? "Clientes" : "Conectar"}
              </Button>
              {(server.connected_at || sigmaSessions[server.id]) && (
                <Button
                  size="icon"
                  variant="outline"
                  aria-label={`Desconectar ${server.name}`}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await disconnect({ data: { connectionId: server.id } });
                      setSigmaSessions((previous) => { const next = { ...previous }; delete next[server.id]; return next; });
                      await connection.refetch();
                    })
                  }
                >
                  <Unplug className="h-4 w-4" />
                </Button>
              )}
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Remover ${server.name}`}
                disabled={busy}
                onClick={() => {
                  setRemoving(server);
                  setError("");
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </article>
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
                  setEngine(panelServerInput.shape.engine.parse(value));
                  setPanelUrl("");
                }}
                disabled={busy}
              >
                <SelectTrigger aria-label="Tipo de painel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PANEL_CATALOG.map((p) => (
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
            {engine === "koffice" && (
              <p className="text-sm text-muted-foreground">
                Cadastro disponível; conexão em preparação.
              </p>
            )}
            {engine === "sigma" && <p className="text-sm text-muted-foreground">Login experimental para os endereços cadastrados de SlimPlus, Vellaris e X3; outros endereços aguardam validação.</p>}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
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
            setPassword("");
          }
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              {(!selected.connected_at && !sigmaSessions[selected.id]) && (
                <form
                  className="grid gap-3 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      try {
                        if (selected.engine === "sigma") {
                          const authorized = await prepareSigma({ data: { connectionId: selected.id } });
                          const session = await loginSigma(authorized.origin, username, password);
                          setSigmaSessions((previous) => ({ ...previous, [selected.id]: session }));
                          try { setDirectory(await readSigma(authorized.origin, session.token, 1, "")); }
                          catch (error) {
                            if (error instanceof SigmaSessionExpiredError) setSigmaSessions((previous) => { const next = { ...previous }; delete next[selected.id]; return next; });
                            setDirectory(null);
                            throw error;
                          }
                          return;
                        }
                        await login({ data: { connectionId: selected.id, username, password } });
                        const refreshed = await connection.refetch();
                        setSelected(refreshed.data?.find((s) => s.id === selected.id) ?? null);
                      } finally { setPassword(""); }
                    });
                  }}
                >
                  <div className="space-y-2">
                    <Label htmlFor="panel-user">Usuário do painel</Label>
                    <Input
                      id="panel-user"
                      autoComplete="off"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={busy}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="panel-password">Senha do painel</Label>
                    <Input
                      id="panel-password"
                      type="password"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={busy}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={busy || !username.trim() || !password}>
                    {busy ? "Conectando…" : "Conectar conta"}
                  </Button>
                </form>
              )}
              {(selected.connected_at || sigmaSessions[selected.id]) && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-success">{selected.engine === "sigma" ? `Conexão salva${sigmaSessions[selected.id]?.balance ? ` · ${sigmaSessions[selected.id]?.balance} créditos` : ""}` : "Conta conectada"}</span>
                    {selected.engine === "progestor" && <Button variant="outline" asChild>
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
                      placeholder="Buscar usuário"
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

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2, Users, ListVideo, Wifi, Phone, Layers, Loader2, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { ClientMigrateButtons } from "@/components/ClientMigrateButtons";
import { RenewDeviceButton } from "@/components/RenewDeviceButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppLogo } from "@/components/AppLogo";
import { CustomerCountryFlag } from "@/components/CustomerCountryFlag";
import { APP_CATALOG, enabledApps, findApp } from "@/lib/app-catalog";
import { useIsTrial, usePlan } from "@/hooks/use-trial";
import { planLimitError } from "@/lib/license-plans";
import { PlanUsage } from "@/components/PlanUsage";
import { TrialLocked } from "@/components/TrialLocked";
import { CLIENTS_KEY, personKey, updateClientDetails, TRIAL_LIMITS, type Client, type ClientGroup } from "@/lib/clients";
import { directoryInput, legacyDirectory, type DirectoryInput } from "@/lib/client-directory";
import { readClientDirectory } from "@/lib/client-directory.functions";
import { formatPhone, relativeTime } from "@/lib/iptv";
import { deviceLabel } from "@/lib/device-label";
import { isValidDeviceIdentifier } from "@/lib/device-identifier";
import { DeviceIdentifierInput } from "@/components/DeviceIdentifierInput";
import { useCloudStore as useLocalStore } from "@/hooks/use-cloud-store";
import { PlaylistDialog } from "@/components/PlaylistDialog";
import { sendPlaylistTo, readPlaylistsFrom, wipeDevicePlaylists } from "@/lib/device-session";
import type { Playlist } from "@/lib/clients";
import { needsDeviceKey } from "@/lib/portal-drivers";
import { getResellerProfile } from "@/lib/reseller.functions";

const directoryOptions = (userId: string, input: DirectoryInput) => queryOptions({
  queryKey: ["client-directory", userId, input],
  queryFn: () => readClientDirectory({ data: input }),
  staleTime: 0,
});

export const Route = createFileRoute("/_authenticated/clientes")({
  loader: async ({ context }) => {
    const commercial = await getResellerProfile();
    if (commercial.master || commercial.reseller) return;
    await context.queryClient.ensureQueryData(directoryOptions(context.user.id, directoryInput.parse({})));
  },
  pendingComponent: () => <div className="p-8 text-muted-foreground">Carregando clientes…</div>,
  errorComponent: ({ reset }) => <div className="space-y-4 p-8"><p role="alert">Não foi possível carregar os clientes.</p><Button onClick={reset}>Tentar novamente</Button></div>,
  head: () => ({
    meta: [
      { title: "Clientes — UpLIST" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Cadastre clientes com aplicativo, MAC e Device Key." },
      { property: "og:title", content: "Clientes — UpLIST" },
      { property: "og:description", content: "Cadastro de clientes IPTV com app, MAC e Device Key." },
    ],
  }),
  component: ClientsPage,
});

const FALLBACK_APP = APP_CATALOG[0];

function ClientsPage() {
  const [clients, setClients, clientsReady, loadClients] = useLocalStore<Client[]>(CLIENTS_KEY, [], { loadOnMount: false });
  const { user } = Route.useRouteContext();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [appFilter, setAppFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<25 | 50>(25);
  const [preparing, setPreparing] = useState(false);
  useEffect(() => { const timer = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [q]);
  const input = useMemo(() => ({ query, app: appFilter, page, pageSize }), [query, appFilter, page, pageSize]);
  const fetchDirectory = useServerFn(readClientDirectory);
  const result = useQuery({ ...directoryOptions(user.id, input), queryFn: () => fetchDirectory({ data: input }), placeholderData: keepPreviousData });
  const directory = clientsReady ? legacyDirectory(clients, input) : result.data ?? legacyDirectory([], input);
  const { groups, usage } = directory;
  const pages = Math.max(1, Math.ceil(directory.total / pageSize));
  async function prepare(action: () => void) {
    if (preparing) return;
    setPreparing(true);
    try { await loadClients(); action(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível carregar os clientes."); }
    finally { setPreparing(false); }
  }
  const isTrial = useIsTrial();
  const plan = usePlan();
  const [sync, setSync] = useState<{ done: number; total: number; fail: number } | null>(null);
  async function refreshAll() {
    let all: Client[];
    try { all = await loadClients(); } catch { toast.error("Não foi possível carregar os aparelhos."); return; }
    const list = all.filter((c) => c.mac && c.key);
    if (!list.length) { toast.info("Nenhum aparelho para atualizar"); return; }
    let done = 0, fail = 0, skip = 0;
    setSync({ done, total: list.length, fail });
    const queue = [...list];
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          const pl = await readPlaylistsFrom(c);
          const id = c.id;
          if (pl) { if (!await setClients((all) => all.map((x) => x.id === id ? { ...x, playlists: pl } : x))) fail++; } else skip++;
        } catch { fail++; }
        done++; setSync({ done, total: list.length, fail });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setSync(null);
    const ok = list.length - fail - skip;
    toast[fail ? "warning" : "success"](`${ok} TV(s) atualizada(s)${fail ? `, ${fail} com erro` : ""}${skip ? `, ${skip} de app manual` : ""}`);
  }
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Client | null>(null);
  const [editingPerson, setEditingPerson] = useState<ClientGroup | null>(null);
  const [personName, setPersonName] = useState("");
  const [personPhone, setPersonPhone] = useState("");
  const [playlistPerson, setPlaylistPerson] = useState<ClientGroup | null>(null);
  const [sending, setSending] = useState(false);

  const [wipe, setWipe] = useState<{ group: ClientGroup; step: 1 | 2 } | null>(null);
  const [wiping, setWiping] = useState(false);
  async function wipeGroup(g: ClientGroup) {
    setWiping(true);
    const notice = toast.loading(`Apagando listas de ${g.apps.length} aparelho(s)…`);
    let removed = 0, kept = 0, manual = 0;
    const errors: string[] = [];
    try {
      for (const device of g.apps) {
        const full = clients.find((c) => c.id === device.id) ?? device;
        const label = deviceLabel(full);
        try {
          const r = await wipeDevicePlaylists(full);
          removed += r.removed; kept += r.kept; if (r.manual) manual++;
          if (r.failed) errors.push(`${label}: ${r.failed} lista(s) não apagada(s)`);
          if (!await setClients((all) => all.map((c) => c.id === full.id ? { ...c, playlists: r.playlists } : c))) errors.push(`${label}: não salvo na conta`);
        } catch (error) { errors.push(`${label}: ${error instanceof Error ? error.message : "falhou"}`); }
      }
      const parts = [`${removed} lista(s) apagada(s)`];
      if (kept) parts.push(`${kept} protegida(s) por PIN mantida(s)`);
      if (manual) parts.push(`${manual} app(s) só de envio: apague também na TV`);
      if (errors.length) toast.warning(`Concluído com ${errors.length} erro(s)`, { description: `${parts.join(" · ")}\n${errors.join("\n")}` });
      else toast.success(parts.join(" · "));
    } finally { toast.dismiss(notice); setWiping(false); }
  }

  async function sendPlaylist(p: Playlist, targets: Client[] = []) {
    if (!playlistPerson || sending || targets.length === 0) return;
    setSending(true);
    const devices = targets;
    const notice = toast.loading(`Enviando para ${devices.length} aparelho(s)…`);
    let count = 0;
    const errors: string[] = [];
    try {
      for (const device of devices) {
        try {
          const playlists = await sendPlaylistTo(device, p);
          if (!await setClients((all) => all.map((c) => c.id === device.id ? { ...c, playlists } : c))) throw new Error("Lista enviada à TV, mas não salva na conta.");
          count++;
        } catch (error) {
          errors.push(`${findApp(device.appId)?.name ?? device.appId} · ${device.mac}: ${error instanceof Error ? error.message : "Não foi possível enviar"}`);
        }
      }
      if (errors.length) toast.error(`${count} enviado(s), ${errors.length} com erro`, { description: errors.join("\n") });
      else toast.success(`Lista enviada para ${count} aparelho(s)`);
    } finally { toast.dismiss(notice); setSending(false); }
  }

  async function save(c: Client): Promise<boolean> {
    const lim = planLimitError(clients, c, plan);
    if (lim) { toast.error("Limite do plano atingido", { description: lim }); return false; }
    const k = personKey(c);
    const linked = clients.some((x) => x.id !== c.id && personKey(x) === k);
    const saved = await setClients((all) => {
      const next = all.some((x) => x.id === c.id) ? all.map((x) => (x.id === c.id ? c : x)) : [...all, c];
      // keep the same person's name in sync across all their apps
      return next.map((x) => (x.whatsapp && personKey(x) === k ? { ...x, name: c.name } : x));
    });
    if (!saved) return false;
    toast.success(editing?.id ? "Cliente atualizado" : linked ? "App vinculado ao cliente" : "Cliente cadastrado");
    return true;
  }

  if (!FALLBACK_APP) return null;
  if (isTrial && (usage.people >= TRIAL_LIMITS.people || usage.macs >= TRIAL_LIMITS.macs)) return <TrialLocked />;
  return (
    <div className="space-y-6">
      <PlanUsage macs={usage.macs} />
      <section className="panel p-4 sm:p-5 md:p-7">
        <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl bg-hero p-4 sm:p-5 text-primary-foreground shadow-glow md:p-6">
          <div className="pointer-events-none absolute inset-0 hero-grid" /><div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/40 to-transparent" />
          <div className="relative hidden h-14 w-14 shrink-0 place-items-center sm:grid rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 ring-1 ring-inset ring-primary/40 backdrop-blur"><Users className="h-6 w-6" /></div>
          <div className="relative flex-1">
            <h1 className="text-xl font-black tracking-tight sm:text-2xl">Clientes</h1>
            <p className="text-sm text-primary-foreground/75">Cadastre cada cliente com o aplicativo, o MAC e a Device Key dele.</p>
          </div>
          <Button variant="outline" disabled={!!sync || preparing} className="relative h-11 rounded-xl border-primary-foreground/25 bg-primary-foreground/10 px-4 font-bold text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground" onClick={refreshAll}>
            {sync ? <><Loader2 className="h-4 w-4 animate-spin" /> {sync.done}/{sync.total}</> : <><RefreshCw className="h-4 w-4" /> Atualizar todas as TVs</>}
          </Button>
          <Button disabled={preparing} className="relative bg-cta-glass h-11 px-5 rounded-xl font-bold" onClick={() => void prepare(() => { setEditing(null); setOpen(true); })}>
            <Plus className="h-4 w-4" /> Cadastrar cliente
          </Button>
        </div>
        <div className="relative mt-5">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar clientes" maxLength={100} className="h-11 rounded-xl bg-card pl-9" placeholder="Buscar por nome, WhatsApp, MAC ou aplicativo..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          <select aria-label="Filtrar aplicativo" className="h-10 max-w-full rounded-lg border border-input bg-card px-3 text-sm" value={appFilter} onChange={(e) => { setAppFilter(e.target.value); setPage(1); }}>
            <option value="">Todos os aplicativos</option>{enabledApps().map((app) => <option key={app.id} value={app.id}>{app.name}</option>)}
          </select>
          <select aria-label="Clientes por página" className="h-10 rounded-lg border border-input bg-card px-3 text-sm" value={pageSize} onChange={(e) => { setPageSize(e.target.value === "50" ? 50 : 25); setPage(1); }}><option value="25">25 por página</option><option value="50">50 por página</option></select>
          {(q || appFilter) && <Button variant="ghost" onClick={() => { setQ(""); setQuery(""); setAppFilter(""); setPage(1); }}>Limpar filtros</Button>}
        </div>
      </section>

      <section className="panel p-5 md:p-6" aria-busy={!clientsReady && result.isFetching}>
        <h2 className="mb-4 text-lg font-extrabold">Clientes cadastrados ({directory.total})</h2>
        {!clientsReady && result.isError && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-destructive"><span>Não foi possível atualizar os clientes.</span><Button variant="outline" onClick={() => void result.refetch()}>Tentar novamente</Button></div>}
        {!clientsReady && result.isPending ? <p className="p-8 text-center text-sm text-muted-foreground">Carregando clientes…</p> : groups.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            {usage.people === 0 ? 'Nenhum cliente ainda. Clique em "Cadastrar cliente".' : "Nenhum cliente encontrado."}
          </p>
        ) : (
          <div className="gap-3 lg:columns-2 2xl:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid">
            {groups.map((g) => {
              const total = g.apps.reduce((n, c) => n + c.playlists.length, 0);
              const firstDevice = g.apps[0];
              if (!firstDevice) return null;
              const first = findApp(firstDevice.appId) ?? FALLBACK_APP;
              return (
                <div key={g.key} className="client-card inline-block w-full min-w-0 rounded-3xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-card shadow-[0_0_18px_-4px_var(--color-primary)] ring-1 ring-primary/50 [&>*]:h-full! [&>*]:w-full! [&>*]:rounded-none"><AppLogo app={first} size={56} /></div>
                    <div className="min-w-0 flex-1 border-l border-border pl-3">
                      <div className="truncate text-lg font-extrabold">{g.name}</div>
                      <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"><Phone className="h-3 w-3 shrink-0" /><CustomerCountryFlag phone={g.whatsapp} /><span className="min-w-0 break-words">{g.whatsapp ? formatPhone(g.whatsapp) : "Sem telefone"}</span></div>
                    </div>
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-primary-foreground">{g.apps.length} {g.apps.length === 1 ? "app" : "apps"}</span>
                  </div>
                  <div className="mt-4 grid gap-2">
                    {g.apps.map((c) => {
                      const app = findApp(c.appId) ?? FALLBACK_APP;
                      return (
                        <div key={c.id} className="client-tile min-w-0 rounded-xl p-2.5">
                          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                            <div className="flex min-w-0 items-center gap-2">
                            <AppLogo app={app} size={28} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-extrabold uppercase">{app.name}</div>
                              <div className="flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground"><Wifi className="h-3 w-3 text-primary" /> {c.mac.toUpperCase()} · {c.playlists.length} {c.playlists.length === 1 ? "lista" : "listas"}</div>
                            </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-t border-border/60 pt-2 sm:border-0 sm:pt-0">
                            <Button asChild size="icon" className="bg-cta h-8 w-8 rounded-lg text-primary-foreground" aria-label="Abrir playlists" title="Abrir playlists">
                              <Link to="/" search={{ client: c.id }}><ListVideo className="h-4 w-4" /></Link>
                            </Button>
                            <RenewDeviceButton userId={user.id} urls={c.playlists.map((p) => p.url)} />
                            <ClientMigrateButtons userId={user.id} name={g.name} urls={c.playlists.map((p) => p.url)} />
                            <Button disabled={preparing} size="icon" className="h-8 w-8 rounded-lg bg-linear-to-br from-muted-foreground to-muted-foreground/80 text-background shadow-[0_4px_14px_-4px_var(--color-muted-foreground)] hover:brightness-110" aria-label="Editar aplicativo" title="Editar aplicativo" onClick={() => void prepare(() => { setEditing(c); setOpen(true); })}><Pencil className="h-3.5 w-3.5" /></Button>
                            <Button disabled={preparing} size="icon" className="h-8 w-8 rounded-lg bg-linear-to-br from-destructive to-destructive/80 text-destructive-foreground shadow-[0_4px_14px_-4px_var(--color-destructive)] hover:brightness-110" aria-label={`Excluir ${app.name}`} title={`Excluir ${app.name}`} onClick={() => void prepare(() => setToDelete(c))}><Trash2 className="h-3.5 w-3.5" /></Button>
                            </div>
                          </div>
                          {c.notes && <p className="mt-1.5 w-fit max-w-full whitespace-pre-wrap break-words rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-primary [overflow-wrap:anywhere]">{c.notes}</p>}
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
                    <div className="flex w-full items-center justify-between gap-2 sm:col-span-2">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Layers className="h-3.5 w-3.5 text-primary" /> {total} {total === 1 ? "lista" : "listas"} no total</span>
                    </div>
                    <Button disabled={sending || preparing} onClick={() => void prepare(() => setPlaylistPerson(g))} className="bg-cta h-10 w-full min-w-0 max-w-full px-3 text-sm text-primary-foreground sm:col-span-2">
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Nova playlist
                    </Button>
                    <Button disabled={preparing} variant="outline" className="h-9 flex-1 rounded-xl" onClick={() => void prepare(() => { setEditingPerson(g); setPersonName(g.name); setPersonPhone(formatPhone(g.whatsapp ?? "")); })}>
                      <Pencil className="h-4 w-4" /> Editar cliente
                    </Button>
                    <Button disabled={preparing} variant="outline" className="h-9 rounded-xl" onClick={() => void prepare(() => { setEditing({ name: g.name, whatsapp: g.whatsapp }); setOpen(true); })}>
                      <Plus className="h-4 w-4" /> Adicionar app
                    </Button>
                    
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <nav aria-label="Paginação de clientes" className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-sm text-muted-foreground">{directory.total ? `${(directory.page - 1) * pageSize + 1}–${Math.min(directory.page * pageSize, directory.total)} de ${directory.total}` : "0 clientes"}</span>
          <div className="flex items-center gap-3"><Button variant="outline" size="icon" aria-label="Página anterior" title="Página anterior" disabled={directory.page <= 1 || (!clientsReady && result.isPlaceholderData)} onClick={() => setPage(directory.page - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="min-w-20 text-center text-sm">{directory.page} / {pages}</span><Button variant="outline" size="icon" aria-label="Próxima página" title="Próxima página" disabled={directory.page >= pages || (!clientsReady && result.isPlaceholderData)} onClick={() => setPage(directory.page + 1)}><ChevronRight className="h-4 w-4" /></Button></div>
        </nav>
      </section>

      <ClientForm open={open} initial={editing} onClose={() => setOpen(false)} onSave={save}
        isDuplicate={(mac, appId, id) => clients.some((x) => x.mac === mac && x.appId === appId && x.id !== id)} />
      <PlaylistDialog open={!!playlistPerson} initial={null} chooseDevices siblings={playlistPerson?.apps ?? []}
        onClose={() => setPlaylistPerson(null)} onSave={(p, targets) => { void sendPlaylist(p, targets); }} />

      <Dialog open={!!editingPerson} onOpenChange={(o) => !o && setEditingPerson(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar cliente</DialogTitle></DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!editingPerson) return;
            if (!personName.trim()) { toast.error("Informe o nome do cliente"); return; }
            const ids = editingPerson.apps.map((c) => c.id);
            if (!await setClients((all) => updateClientDetails(all, ids, personName, personPhone))) return;
            setEditingPerson(null);
            toast.success("Cliente atualizado");
          }} className="space-y-4">
            <Input aria-label="Nome do cliente" placeholder="Nome do cliente" value={personName} onChange={(e) => setPersonName(e.target.value)} />
            <Input aria-label="WhatsApp do cliente" placeholder="Telefone (21)99999-9999" inputMode="tel" value={personPhone} onChange={(e) => setPersonPhone(formatPhone(e.target.value))} />
            {editingPerson && editingPerson.apps.some((c) => c.playlists.length > 0) && (
              <button type="button" disabled={wiping || sending} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50" onClick={() => { const g = editingPerson; setEditingPerson(null); setWipe({ group: g, step: 1 }); }}>
                <Trash2 className="h-3 w-3" /> Apagar listas de todos os aparelhos
              </button>
            )}
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditingPerson(null)}>Cancelar</Button>
              <Button type="submit">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!wipe} onOpenChange={(o) => !o && setWipe(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{wipe?.step === 2 ? "Tem certeza absoluta?" : `Apagar as listas de todos os aparelhos de ${wipe?.group.name}?`}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{wipe?.step === 2
            ? "Isso não pode ser desfeito. Todos os aparelhos deste cliente ficarão sem lista."
            : `Serão apagadas as listas de ${wipe?.group.apps.length ?? 0} aparelho(s) deste cliente. Listas protegidas por PIN serão mantidas.`}</p>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setWipe(null)}>Cancelar</Button>
            {wipe?.step === 2
              ? <Button variant="destructive" onClick={() => { const g = wipe.group; setWipe(null); void wipeGroup(g); }}>Sim, apagar tudo</Button>
              : <Button variant="destructive" onClick={() => wipe && setWipe({ ...wipe, step: 2 })}>Continuar</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader className="items-center text-center"><DialogTitle>Excluir o aplicativo {toDelete ? (findApp(toDelete.appId)?.name ?? toDelete.appId) : ""}?</DialogTitle>{toDelete?.mac && <span className="mt-1 inline-block rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-primary">{toDelete.mac.toUpperCase()}</span>}</DialogHeader>
          <p className="text-sm text-muted-foreground">Este aplicativo será removido de {toDelete?.name || "este cliente"} e as playlists salvas nele serão apagadas.</p>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={async () => { if (!await setClients((all) => all.filter((x) => x.id !== toDelete?.id))) return; setToDelete(null); toast.success("Aplicativo excluído"); }}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ClientForm({ open, initial, onClose, onSave, isDuplicate }: {
  open: boolean; initial: Partial<Client> | null; onClose: () => void; onSave: (c: Client) => Promise<boolean>;
  isDuplicate: (mac: string, appId: string, id: string | undefined) => boolean;
}) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [appId, setAppId] = useState(FALLBACK_APP?.id ?? "");
  const [appQ, setAppQ] = useState("");
  const [mac, setMac] = useState("");
  const [key, setKey] = useState("");
  const [notes, setNotes] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setName(initial?.name ?? ""); setWhatsapp(initial?.whatsapp ?? ""); setAppId(initial?.appId ?? FALLBACK_APP?.id ?? "");
    setMac(initial?.mac ?? ""); setKey(initial?.key ?? ""); setNotes(initial?.notes ?? ""); setAppQ("");
  }
  if (!open && wasOpen) setWasOpen(false);

  // Only apps with the upload API active are offered; when editing a client on a disabled app, keep that app visible.
  const activeApps = enabledApps();
  const currentApp = initial?.appId ? findApp(initial.appId) : undefined;
  const appList = currentApp && !activeApps.some((a) => a.id === currentApp.id) ? [currentApp, ...activeApps] : activeApps;
  const apps = appList.filter((a) => !appQ || a.name.toLowerCase().includes(appQ.toLowerCase()));

  async function submit() {
    if (saving) return;
    if (!name.trim()) { toast.error("Informe o nome do cliente"); return; }
    if (!isValidDeviceIdentifier(appId, mac)) { toast.error("Identificação inválida", { description: appId === "cap-player" ? "Informe o MAC ou marque Usuário Windows e informe o UUID completo." : "Use o formato XX:XX:XX:XX:XX:XX" }); return; }
    if (isDuplicate(mac, appId, initial?.id)) { toast.error("Já existe um cliente com esse MAC nesse aplicativo"); return; }
    setSaving(true);
    const ok = await onSave({
      id: initial?.id ?? crypto.randomUUID(), name: name.trim(), whatsapp: whatsapp.trim() || undefined, notes: notes.trim() || undefined,
      appId, mac, key: needsDeviceKey(appId) ? key : "", lastAccess: initial?.lastAccess ?? Date.now(), playlists: initial?.playlists ?? [],
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{initial?.id ? "Editar app do cliente" : initial ? `Adicionar app para ${initial.name}` : "Cadastrar cliente"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Nome do cliente" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Telefone (21)99999-9999" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(formatPhone(e.target.value))} />
          </div>
          <div className="space-y-2 rounded-xl border p-2">
            <Input className="h-8" placeholder="Pesquisar aplicativo..." value={appQ} onChange={(e) => setAppQ(e.target.value)} />
            <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto">
              {apps.map((a) => (
                <button key={a.id} type="button" onClick={() => setAppId(a.id)}
                  className={`flex items-center gap-2 rounded-lg border p-1.5 text-left text-xs font-bold uppercase ${a.id === appId ? "border-highlight bg-highlight-soft" : "bg-card"}`}>
                  <AppLogo app={a} size={24} /> <span className="truncate">{a.name}</span>
                </button>
              ))}
            </div>
          </div>
          <DeviceIdentifierInput appId={appId} value={mac} onChange={setMac} />
          {needsDeviceKey(appId) && <Input placeholder="Device Key / Senha do app" value={key} onChange={(e) => setKey(e.target.value)} />}
          <Input placeholder="Observações (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <DialogFooter><Button disabled={saving} className="bg-cta text-primary-foreground" onClick={submit}>{saving ? "Salvando…" : initial?.id ? "Salvar" : "Cadastrar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

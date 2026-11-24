import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, ChevronRight, Clock, RefreshCw, Copy, History, Loader2, MessageCircle, Monitor, Search, Server, Trash2, Unplug, Zap } from "lucide-react";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { panelCanTrySigma } from "@/lib/panels";
import { sigmaTrial } from "@/lib/sigma-browser";
import { fillTemplate, parsePartnerApps, partnerSection, trialMessage, trialServerName, type PartnerApp, type TrialResult, type TrialServer } from "@/lib/sigma-trial";
import { usePanelSessions } from "@/components/PanelSessions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { usePlaylistScroll } from "@/hooks/use-playlist-scroll";
import { useServerArrival } from "@/hooks/use-server-arrival";
import { serverLabel } from "@/lib/server-label";
import { TrialSendToDevice } from "@/components/TrialSendToDevice";
import { QuickPanelTrial } from "@/components/QuickPanelTrial";
import { SigmaRenewDialog } from "@/components/SigmaRenewDialog";
import { RenewClientList } from "@/components/RenewClientList";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/gerar-teste")({
  validateSearch: (s: Record<string, unknown>): { cliente?: string; telefone?: string } => ({
    ...(typeof s["cliente"] === "string" && s["cliente"] ? { cliente: s["cliente"].slice(0, 120) } : {}),
    ...(typeof s["telefone"] === "string" && s["telefone"] ? { telefone: s["telefone"].slice(0, 30) } : {}),
  }),
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/gerar-teste", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
    return { canRenew: access.master || access.settings.some((s) => s.area === "feature:renovacao" && s.enabled) };
  },
  head: () => ({ meta: [
    { title: "Gerar Teste — UpLIST" },
    { name: "description", content: "Gere testes nos seus painéis e envie só usuário, senha e lista ao cliente." },
    { property: "og:title", content: "Gerar Teste — UpLIST" },
    { property: "og:description", content: "Escolha painel, servidor e pacote de teste em poucos cliques." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: GenerateTrial,
});

type TrialEntry = TrialResult & { id: string; createdAt: string; panel: string; panelId?: string; client: string; whatsapp: string; apps: PartnerApp[]; hours: number | null; connections: number };

function GenerateTrial() {
  const { user, canRenew } = Route.useRouteContext();
  const search = Route.useSearch();
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", user.id], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const authorize = useServerFn(prepareSigmaServerChange);
  const panels = query.data.filter((p) => (p.engine === "sigma" && panelCanTrySigma(p)) || ((p.engine === "koffice" || p.engine === "warez" || p.engine === "progestor") && !!p.connected_at));
  const [panelId, setPanelId] = useState("");
  const [servers, setServers] = useState<TrialServer[] | null>(null);
  const [serverReadRevision, setServerReadRevision] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [serverId, setServerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [name, setName] = useState(search.cliente ?? "");
  const [whatsapp, setWhatsapp] = useState(search.telefone ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrialEntry | null>(null);
  const [history, setHistory] = useCloudStore<TrialEntry[]>("trial-history", []);
  const [serverSearch, setServerSearch] = useState("");
  const [renewUser, setRenewUser] = useState("");
  const [renewPanelId, setRenewPanelId] = useState("");
  const [renewing, setRenewing] = useState<{ panelId: string; customerId?: string } | null>(null);
  const panel = panels.find((p) => p.id === panelId);
  const quick = panel && panel.engine !== "sigma" ? panel : undefined;
  const session = panel && !quick ? sessions[panel.id] : undefined;
  const serversRef = usePlaylistScroll(serverReadRevision, !!panel && !!session && !quick && !!servers?.length);
  const serverGridRef = useServerArrival(serverReadRevision, !!panel && !!session && !quick && !!servers?.length);

  useEffect(() => {
    setServers(null); setServerId(""); setPackageId(""); setLoadError("");
    if (!panel || !session || quick) return;
    let alive = true;
    authorize({ data: { connectionId: panel.id } })
      .then(({ origin }) => sigmaTrial.servers(origin, session.token))
      .then((list) => { if (alive) { setServers(list); setServerReadRevision((revision) => revision + 1); } },
        (e) => { if (alive) setLoadError(e instanceof Error ? e.message : "Não foi possível ler os servidores."); });
    return () => { alive = false; };
  }, [panel?.id, session?.token, authorize]);

  const server = servers?.find((s) => s.id === serverId);
  const pkg = server?.packages.find((p) => p.id === packageId);

  async function generate() {
    if (!panel || !session || !server || !pkg || busy) return;
    setBusy(true);
    try {
      const { origin } = await authorize({ data: { connectionId: panel.id } });
      const r = await sigmaTrial.create(origin, session.token, {
        server_id: server.id, package_id: pkg.id, connections: pkg.connections,
        ...(pkg.hours ? { trial_hours: pkg.hours } : {}),
        ...(name.trim() ? { name: name.trim() } : {}), ...(whatsapp.trim() ? { whatsapp } : {}),
      });
      const base = { ...r, server: trialServerName(server.name), pkg: r.pkg || pkg.name };
      const panelText = r.id ? await sigmaTrial.playlistText(origin, session.token, r.id) : "";
      const source = panelText || (pkg.template ? fillTemplate(pkg.template, { ...base, connections: pkg.connections }) : "");
      const apps = source ? parsePartnerApps(partnerSection(source)) : [];
      const entry: TrialEntry = { ...base, id: crypto.randomUUID(), createdAt: new Date().toISOString(), panel: panel.name, panelId: panel.id, client: name.trim(), whatsapp: whatsapp.trim(), apps, hours: pkg.hours, connections: pkg.connections };
      setResult(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 20));
      toast.success("Teste gerado");
    } catch (e) {
      // Never retried automatically: the panel may already have created the test.
      toast.error(e instanceof Error ? e.message : "Falha ao gerar o teste. Confira no painel antes de tentar de novo.");
    } finally { setBusy(false); }
  }

  const message = result ? trialMessage(result, result.client) : "";
  const phone = (result?.whatsapp ?? "").replace(/\D/g, "");
  const copy = (text: string, label: string) => navigator.clipboard.writeText(text).then(() => toast.success(`${label} copiado`), () => toast.error("Não foi possível copiar"));

  const apps = result?.apps ?? [];
  const fullMessage = apps.length ? `${message}\n\n📲 Apps parceiros:\n${apps.map((a) => `• ${a.name} — Código: ${a.code}`).join("\n")}` : message;
  const resetResult = () => setResult(null);
  const sigmaPanelOf = (h: TrialEntry) => panels.find((p) => p.engine === "sigma" && (h.panelId ? p.id === h.panelId : p.name === h.panel));
  const renewPanel = renewing ? panels.find((p) => p.id === renewing.panelId) : undefined;
  const renewSession = renewPanel ? sessions[renewPanel.id] : undefined;
  const connectedSigmaPanels = panels.filter((p) => p.engine === "sigma" && sessions[p.id]);
  const renewTarget = !canRenew ? undefined : connectedSigmaPanels.find((p) => p.id === (renewPanelId || panelId))
    ?? (connectedSigmaPanels.length === 1 ? connectedSigmaPanels[0] : undefined);
  const shownServers = (servers ?? []).filter((s) => s.name.toLowerCase().includes(serverSearch.trim().toLowerCase()));
  const fmt = (v: string) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"; };

  return <div className="trial-workspace mx-auto w-full space-y-6">
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b pb-5">
      <div className="min-w-0">
        <h1 className="flex items-center gap-3 text-2xl font-bold"><span className="trial-tone trial-icon grid size-10 shrink-0 place-items-center rounded-lg"><Zap className="size-6" /></span>Gerar Teste</h1>
        {search.cliente && <p className="mt-1 truncate text-sm text-muted-foreground">Cliente: <strong className="text-foreground">{search.cliente}</strong></p>}
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0"><Link to="/paineis"><Server className="size-4" />Painéis</Link></Button>
    </header>

    <Tabs defaultValue="generate" className="space-y-6">
      <TabsList className={`grid h-auto w-full gap-1 p-1 sm:inline-grid sm:w-auto ${canRenew ? "grid-cols-3" : "grid-cols-2"}`}>
        <TabsTrigger value="generate" className="trial-tone trial-tab min-w-0 flex-col gap-1.5 px-2 py-2.5 text-xs sm:flex-row sm:px-5 sm:text-sm"><Zap className="size-4 shrink-0" /><span>Novo teste</span></TabsTrigger>
        {canRenew && <TabsTrigger value="renew" data-tone="renewal" className="trial-tone trial-tab min-w-0 flex-col gap-1.5 px-2 py-2.5 text-xs sm:flex-row sm:px-5 sm:text-sm"><RefreshCw className="size-4 shrink-0" /><span>Renovação</span></TabsTrigger>}
        <TabsTrigger value="history" data-tone="history" className="trial-tone trial-tab min-w-0 flex-col gap-1.5 px-2 py-2.5 text-xs sm:flex-row sm:px-5 sm:text-sm"><History className="size-4 shrink-0" /><span>Histórico</span><span className="hidden rounded-md bg-muted px-1.5 text-xs tabular-nums sm:inline">{Math.min(history.length, 20)}</span></TabsTrigger>
      </TabsList>

      <TabsContent value="generate" className="space-y-6">
      <div className="space-y-4 border-b pb-5">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Novo teste</h2>
          {panel && <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><span className={`size-2 shrink-0 rounded-full ${quick || session ? "bg-success" : "bg-warning"}`} />{quick || session ? "Conectado" : "Desconectado"}<span aria-hidden="true">·</span><span className="truncate">{panel.name}</span></p>}
        </div>
      {panels.length > 0 && <div className="min-w-0 space-y-1.5">
        <Label>Painel do teste</Label>
        <PanelChoices label="Painel do teste" value={panelId} onChange={(v) => { setPanelId(v); setServerSearch(""); }} panels={panels.map((p) => ({ id: p.id, name: p.name, type: p.engine === "koffice" ? "K-Office" : p.engine === "warez" ? "Warez" : p.engine === "progestor" ? "ProGestor" : "Sigma", connected: p.engine !== "sigma" || !!sessions[p.id] }))} />
      </div>}
    </div>

    {(!panels.length || !panel || (panel && !quick && !session)) && <div className="flex min-h-56 flex-col items-center justify-center gap-3 py-8 text-center">
      <div data-tone={panel ? "history" : "server"} className="trial-tone trial-icon grid size-12 place-items-center rounded-full">{panel ? <Unplug className="size-6" /> : <Server className="size-6" />}</div>
      <h3 className="text-base font-semibold">{!panels.length ? "Nenhum painel disponível" : panel ? `${panel.name} está desconectado` : "Qual painel você vai usar?"}</h3>
      {(!panels.length || panel) && <Button asChild variant="outline"><Link to="/paineis">{panel ? "Conectar painel" : "Cadastrar painel"}<ArrowRight className="size-4" /></Link></Button>}
    </div>}

    {quick && <QuickPanelTrial key={quick.id} panel={quick} initialName={search.cliente ?? ""} initialPhone={search.telefone ?? ""} onDone={(r, client, phone, hours) => {
      const entry: TrialEntry = { ...r, id: crypto.randomUUID(), createdAt: new Date().toISOString(), panel: quick.name, client, whatsapp: phone, apps: [], hours, connections: 1 };
      setResult(entry); setHistory((prev) => [entry, ...prev].slice(0, 20));
    }} />}

    {panel && session && <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="min-w-0 space-y-4">
        <div ref={serversRef} key={`servers-arrive-${serverReadRevision}`} className={`${servers?.length ? "playlist-arrive " : ""}grid items-center gap-3 scroll-mt-[calc(var(--license-banner-height,0px)+5.25rem)] md:scroll-mt-[calc(var(--license-banner-height,0px)+3rem)] sm:grid-cols-[minmax(0,1fr)_auto]`}>
          <h2 className="flex min-w-0 items-center gap-2 font-semibold"><span data-tone="server" className="trial-tone trial-icon grid size-8 shrink-0 place-items-center rounded-lg"><Server className="size-4" /></span><span className="truncate">Servidores {servers ? `(${servers.length})` : ""}</span></h2>
          <div className="relative w-full sm:w-60"><Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Buscar servidor" value={serverSearch} onChange={(e) => setServerSearch(e.target.value)} placeholder="Buscar servidor" className="pl-8" /></div>
        </div>
        {loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p>
          : !servers ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo servidores…</p>
          : !servers.length ? <p className="text-sm text-muted-foreground">Este painel não tem pacotes de teste disponíveis.</p>
          : <div ref={serverGridRef} className="grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto p-1.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[1800px]:grid-cols-5">
            {shownServers.map((s, i) => { const label = serverLabel(s.name); return <Button key={s.id} type="button" variant="outline" aria-pressed={serverId === s.id} data-hue={i % 8} title={s.name} aria-label={s.name}
              onClick={() => { setServerId(s.id); setPackageId(s.packages.length === 1 ? s.packages[0]?.id ?? "" : ""); }}
              className="trial-server-chip h-auto min-w-0 items-center justify-start gap-3 whitespace-normal rounded-xl px-2.5 py-2 text-left">
              <span aria-hidden className="trial-server-icon grid size-9 shrink-0 place-items-center rounded-lg text-lg leading-none">{label.icon || <Server className="size-4" />}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold leading-tight">{label.title}</span>{label.tag && <span className="trial-server-tag mt-0.5 block truncate text-[11px] font-bold uppercase tracking-wide">{label.tag}</span>}</span>
              {serverId === s.id ? <CheckCircle2 className="trial-server-tag size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
            </Button>; })}
            {!shownServers.length && <p className="text-sm text-muted-foreground">Nenhum servidor encontrado.</p>}
          </div>}
      </section>

      <section className="min-w-0 space-y-4 border-t pt-5 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
        <h2 className="flex items-center gap-2 font-semibold"><span className="trial-tone trial-icon grid size-8 shrink-0 place-items-center rounded-lg"><Zap className="size-4" /></span>Dados do teste</h2>
        {!server ? <p className="text-sm text-muted-foreground">Escolha um servidor ao lado.</p> : <>
          <div className="space-y-1">
            <Label>Pacote de teste</Label>
            <Select value={packageId} onValueChange={setPackageId}>
              <SelectTrigger><SelectValue placeholder="Selecione o pacote" /></SelectTrigger>
              <SelectContent className="max-h-80">{server.packages.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {pkg && <dl className="trial-summary grid grid-cols-2 gap-2 rounded-lg border p-3 text-sm">
            <div className="col-span-2 min-w-0"><dt className="text-xs text-muted-foreground">Servidor</dt><dd className="truncate font-medium">{server.name}</dd></div>
            <div data-tone="history" className="trial-tone trial-detail"><dt className="flex items-center gap-1 text-xs"><Clock className="size-3" />Duração</dt><dd className="font-semibold">{pkg.hours ? `${pkg.hours} hora${pkg.hours > 1 ? "s" : ""}` : "Do pacote"}</dd></div>
            <div data-tone="renewal" className="trial-tone trial-detail"><dt className="flex items-center gap-1 text-xs"><Monitor className="size-3" />Telas</dt><dd className="font-semibold">{pkg.connections}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-muted-foreground">Apps parceiros</dt><dd className="font-medium">Mostrados após gerar</dd></div>
          </dl>}
          <div className="space-y-1"><Label htmlFor="trial-name">Nome do cliente (opcional)</Label><Input id="trial-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
          <div className="space-y-1"><Label htmlFor="trial-wa">WhatsApp (opcional)</Label><Input id="trial-wa" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={30} /></div>
          <Button className="w-full" onClick={generate} disabled={busy || !pkg}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}Gerar teste</Button>
        </>}
      </section>
    </div>}

      </TabsContent>

      {canRenew && <TabsContent value="renew" className="space-y-5">
        <div className="border-b pb-4"><h2 className="flex items-center gap-2 text-lg font-semibold"><span data-tone="renewal" className="trial-tone trial-icon grid size-9 shrink-0 place-items-center rounded-lg"><RefreshCw className="size-5" /></span>Renovar cliente</h2><p className="mt-1 text-sm text-muted-foreground">Sigma · {connectedSigmaPanels.length} painel{connectedSigmaPanels.length === 1 ? " conectado" : "s conectados"}</p></div>
        {!connectedSigmaPanels.length ? <div className="flex min-h-56 flex-col items-center justify-center gap-3 py-8 text-center"><Unplug className="size-8 text-muted-foreground" /><h3 className="font-semibold">Nenhum painel Sigma conectado</h3><Button asChild variant="outline"><Link to="/paineis">Conectar painel<ArrowRight className="size-4" /></Link></Button></div> : <div className="space-y-4">
          <div className="min-w-0 space-y-2"><Label>Painel para renovação</Label><PanelChoices label="Painel para renovação" value={renewTarget?.id ?? ""} onChange={setRenewPanelId} panels={connectedSigmaPanels.map((p) => ({ id: p.id, name: p.name, type: "Sigma", connected: true }))} /></div>
          <Button disabled={!renewTarget} onClick={() => { if (!renewTarget) return; setRenewUser(""); setRenewing({ panelId: renewTarget.id }); }}><RefreshCw className="size-4" />Buscar outro cliente</Button>
          {renewTarget && sessions[renewTarget.id] && <RenewClientList key={renewTarget.id} panel={renewTarget} token={sessions[renewTarget.id]!.token} onPick={(customerId) => { setRenewUser(""); setRenewing({ panelId: renewTarget.id, customerId }); }} />}
          {renewPanel && renewSession && renewing?.customerId && <SigmaRenewDialog key={`inline:${renewPanel.id}:${renewing.customerId}`} inline open onOpenChange={(o) => { if (!o) setRenewing(null); }} panel={renewPanel} token={renewSession.token} customerId={renewing.customerId} />}
        </div>}
      </TabsContent>}

    <TabsContent value="history">
    <section className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="flex min-w-0 items-center gap-2 font-semibold"><span data-tone="history" className="trial-tone trial-icon grid size-8 shrink-0 place-items-center rounded-lg"><History className="size-4" /></span><span className="truncate">Últimos testes ({Math.min(history.length, 20)})</span></h2>
        {history.length > 0 && <Button size="sm" variant="outline" onClick={() => { if (window.confirm("Apagar todo o histórico de testes?")) setHistory([]); }}><Trash2 className="size-4" />Limpar todos</Button>}
      </div>
      {!history.length ? <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"><History className="size-8 text-muted-foreground" /><p className="font-semibold">Nenhum teste no histórico</p></div>
        : <div className="divide-y">
          {history.slice(0, 20).map((h) => { const historyPanel = sigmaPanelOf(h); return <div key={h.id} className="trial-history-row grid items-center gap-3 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Button variant="ghost" className="h-auto min-w-0 justify-start whitespace-normal px-0 text-left hover:bg-transparent" onClick={() => setResult(h)}><span className="min-w-0 space-y-1">
              <span className="block truncate text-sm font-medium">{h.client || "Sem nome"} · <span className="font-mono">{h.username}</span></span>
              <span className="block break-words text-xs font-normal text-muted-foreground">{h.server} · {h.pkg}</span>
              <span className="block text-xs font-normal text-muted-foreground">Gerado {fmt(h.createdAt)} · Vence {fmt(h.expiresAt)}{h.apps?.length ? ` · ${h.apps.length} apps` : ""}</span>
            </span></Button>
            <div className="flex shrink-0 gap-1">
              {canRenew && historyPanel && sessions[historyPanel.id] && h.username && <Button size="sm" variant="outline" onClick={() => {
                // History keeps its own ID; the dialog resolves the panel customer by exact username.
                setRenewUser(h.username); setRenewing({ panelId: historyPanel.id });
              }}><RefreshCw className="size-4" />Renovar</Button>}
              <Button size="sm" variant="outline" onClick={() => setResult(h)}>Abrir</Button>
              <Button size="icon" variant="ghost" aria-label="Apagar teste do histórico" onClick={() => setHistory((prev) => prev.filter((x) => x.id !== h.id))}><Trash2 className="size-4" /></Button>
            </div>
          </div>; })}
        </div>}
    </section>
    </TabsContent>
    </Tabs>

    {renewPanel && renewSession && !renewing?.customerId && <SigmaRenewDialog key={`${renewPanel.id}:${renewUser}:${renewing?.customerId ?? ""}`} open onOpenChange={(o) => { if (!o) { setRenewing(null); setRenewUser(""); } }}
      panel={renewPanel} token={renewSession.token} initialUsername={renewUser} />}

    <Dialog open={!!result} onOpenChange={(o) => { if (!o) resetResult(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="flex h-9 flex-row items-center pr-10"><DialogTitle className="flex items-center gap-2 text-base"><Zap className="size-4 text-primary" />Teste gerado</DialogTitle></DialogHeader>
        {result && <div className="space-y-4">
          <div className="rounded-2xl border border-success/30 bg-success/5 p-4 sm:p-5">
            <div className="space-y-4">
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                <div className="grid size-11 place-items-center rounded-full bg-success/15"><CheckCircle2 className="size-6 text-success" /></div>
                <div className="min-w-0">
                  <p className="text-lg font-black tracking-tight">Teste gerado com sucesso</p>
                  <p className="truncate text-xs text-muted-foreground">{result.server}{result.pkg ? ` · ${result.pkg}` : ""}</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {([["Usuário", result.username], ["Senha", result.password]] as const).map(([k, v]) => <button key={k} type="button" onClick={() => copy(v, k)}
                  className="group min-w-0 rounded-xl border bg-card p-3 text-left shadow-sm transition hover:border-primary hover:shadow-md">
                  <span className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{k}<Copy className="size-3.5 opacity-60 group-hover:opacity-100" /></span>
                  <span className="mt-1 block truncate font-mono text-2xl font-bold tracking-wide text-foreground">{v}</span>
                </button>)}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {result.expiresAt && <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 text-foreground px-3 py-1 font-semibold"><Clock className="size-3.5" />Vence {new Date(result.expiresAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>}
                {result.client && <span className="inline-flex items-center rounded-full border bg-card px-3 py-1 font-semibold">{result.client}</span>}
              </div>
            </div>
          </div>
          {result.m3u && <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-3">
            <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <p className="flex items-center gap-2 text-sm font-bold text-primary"><Monitor className="size-4 shrink-0" />Lista M3U</p>
              <Button size="sm" onClick={() => copy(result.m3u, "Lista M3U")}><Copy className="size-3.5" />Copiar lista</Button>
            </div>
            <p className="break-all rounded-lg bg-background p-2.5 font-mono text-xs leading-relaxed">{result.m3u}</p>
          </div>}
          <TrialSendToDevice key={result.id} listName={result.server || result.panel} url={result.m3u} initialName={result.client} initialPhone={result.whatsapp} />
          {apps.length > 0 && <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-bold"><span className="h-4 w-1 rounded-full bg-cta" />Apps parceiros <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{apps.length}</span></h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {apps.map((a, i) => <div key={i} className="min-w-0 space-y-2 rounded-xl border border-l-4 border-l-primary bg-card p-3 shadow-sm">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <p className="truncate font-semibold text-primary">{a.name}</p>
                  <Button size="sm" variant="outline" onClick={() => copy(`${a.name}\nCódigo: ${a.code}\nUsuário: ${result.username}\nSenha: ${result.password}`, a.name)}><Copy className="size-3.5" />Copiar</Button>
                </div>
                <dl className="space-y-1 rounded-md bg-muted/50 p-2 font-mono text-sm">
                  {([["Código", a.code], ["Usuário", result.username], ["Senha", result.password]] as const).map(([k, v]) => <div key={k} className="flex min-w-0 items-center gap-2">
                    <dt className="w-16 shrink-0 font-sans text-xs text-muted-foreground">{k}</dt>
                    <dd className="min-w-0 flex-1 truncate">{v}</dd>
                    <button type="button" className="shrink-0 text-muted-foreground hover:text-primary" aria-label={`Copiar ${k} do ${a.name}`} onClick={() => copy(v, k)}><Copy className="size-3.5" /></button>
                  </div>)}
                </dl>
              </div>)}
            </div>
          </div>}
        </div>}
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => copy(fullMessage, "Mensagem")}><Copy className="size-4" />Copiar mensagem</Button>
          <Button asChild><a href={`https://wa.me/${phone ? (phone.length <= 11 ? `55${phone}` : phone) : ""}?text=${encodeURIComponent(fullMessage)}`} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a></Button>
          <Button variant="ghost" onClick={resetResult}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

function PanelChoices({ panels, value, onChange, label }: {
  panels: { id: string; name: string; type: string; connected: boolean }[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
    {panels.map((p, i) => <Button key={p.id} type="button" variant="outline" aria-pressed={value === p.id}
      data-hue={i % 4}
      onClick={() => onChange(p.id)} className="trial-panel-chip h-auto min-h-24 min-w-0 justify-start gap-3 whitespace-normal rounded-lg p-3 text-left">
      <span className="trial-panel-icon grid size-10 shrink-0 place-items-center rounded-lg"><Server /></span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block break-words text-base font-bold">{p.name}</span>
        <span className="trial-panel-muted block text-sm font-semibold">{p.type}</span>
        <span className={`flex items-center gap-1.5 text-sm font-semibold ${p.connected ? "" : "trial-panel-muted"}`}><span className={`size-1.5 shrink-0 rounded-full ${p.connected ? "bg-success" : "bg-warning"}`} />{p.connected ? "Conectado" : "Desconectado"}</span>
      </span>
      <span className="trial-panel-check grid size-5 shrink-0 place-items-center rounded-full">{value === p.id && <CheckCircle2 />}</span>
    </Button>)}
  </div>;
}

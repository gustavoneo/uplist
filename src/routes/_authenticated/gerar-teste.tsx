import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Copy, Loader2, MessageCircle, Server, Zap } from "lucide-react";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { panelCanTrySigma } from "@/lib/panels";
import { sigmaTrial } from "@/lib/sigma-browser";
import { trialMessage, type TrialResult, type TrialServer } from "@/lib/sigma-trial";
import { usePanelSessions } from "@/components/PanelSessions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/gerar-teste")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/gerar-teste", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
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

function GenerateTrial() {
  const { user } = Route.useRouteContext();
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", user.id], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const authorize = useServerFn(prepareSigmaServerChange);
  const panels = query.data.filter((p) => p.engine === "sigma" && panelCanTrySigma(p));
  const [panelId, setPanelId] = useState("");
  const [servers, setServers] = useState<TrialServer[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [serverId, setServerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrialResult | null>(null);
  const panel = panels.find((p) => p.id === panelId);
  const session = panel ? sessions[panel.id] : undefined;

  useEffect(() => {
    setServers(null); setServerId(""); setPackageId(""); setLoadError(""); setResult(null);
    if (!panel || !session) return;
    let alive = true;
    authorize({ data: { connectionId: panel.id } })
      .then(({ origin }) => sigmaTrial.servers(origin, session.token))
      .then((list) => { if (alive) setServers(list); },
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
      setResult({ ...r, server: r.server || server.name, pkg: r.pkg || pkg.name });
      toast.success("Teste gerado");
    } catch (e) {
      // Never retried automatically: the panel may already have created the test.
      toast.error(e instanceof Error ? e.message : "Falha ao gerar o teste. Confira no painel antes de tentar de novo.");
    } finally { setBusy(false); }
  }

  const message = result ? trialMessage(result, name) : "";
  const phone = whatsapp.replace(/\D/g, "");
  const waLink = `https://wa.me/${phone ? (phone.length <= 11 ? `55${phone}` : phone) : ""}?text=${encodeURIComponent(message)}`;
  const copy = (text: string, label: string) => navigator.clipboard.writeText(text).then(() => toast.success(`${label} copiado`), () => toast.error("Não foi possível copiar"));

  return <div className="space-y-6">
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Zap className="size-6 text-primary" />Gerar Teste</h1>
      <p className="text-sm text-muted-foreground">Escolha o painel, o servidor e o pacote. O UpLIST mostra só usuário, senha e lista — sem textos longos.</p>
    </div>

    <section className="space-y-3">
      <h2 className="font-semibold">1. Painel</h2>
      {!panels.length && <p className="text-sm text-muted-foreground">Nenhum painel Sigma cadastrado. <Link to="/paineis" className="text-primary underline">Cadastre em Painéis</Link>.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {panels.map((p) => <Button key={p.id} variant="outline" aria-pressed={panelId === p.id} className="h-auto justify-start gap-2 py-3" onClick={() => setPanelId(p.id)}>
          <Server className="text-primary" /><span className="min-w-0 break-words text-left">{p.name}{!sessions[p.id] && <span className="block text-xs font-normal text-muted-foreground">Conecte em Painéis</span>}</span>
          {panelId === p.id && <CheckCircle2 className="ml-auto" />}
        </Button>)}
      </div>
      {panel && !session && <p className="text-sm text-muted-foreground">Conecte este painel em <Link to="/paineis" className="text-primary underline">Painéis</Link> com usuário e senha.</p>}
    </section>

    {panel && session && <section className="space-y-3">
      <h2 className="font-semibold">2. Servidor</h2>
      {loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p>
        : !servers ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo servidores…</p>
        : !servers.length ? <p className="text-sm text-muted-foreground">Este painel não tem pacotes de teste disponíveis.</p>
        : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {servers.map((s) => <Button key={s.id} variant="outline" aria-pressed={serverId === s.id} className="h-auto justify-start py-3" onClick={() => { setServerId(s.id); setPackageId(""); setResult(null); }}>
            <span className="min-w-0 break-words text-left">{s.name}</span>{serverId === s.id && <CheckCircle2 className="ml-auto" />}
          </Button>)}
        </div>}
    </section>}

    {server && <section className="space-y-3">
      <h2 className="font-semibold">3. Pacote de teste</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {server.packages.map((p) => <Button key={p.id} variant="outline" aria-pressed={packageId === p.id} className="h-auto justify-start py-3" onClick={() => { setPackageId(p.id); setResult(null); }}>
          <span className="min-w-0 break-words text-left">{p.name}</span>{packageId === p.id && <CheckCircle2 className="ml-auto" />}
        </Button>)}
      </div>
    </section>}

    {pkg && <section className="space-y-3">
      <h2 className="font-semibold">4. Cliente (opcional)</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="trial-name">Nome</Label><Input id="trial-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
        <div className="space-y-1"><Label htmlFor="trial-wa">WhatsApp</Label><Input id="trial-wa" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={30} /></div>
      </div>
      <Button onClick={generate} disabled={busy || !!result}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}Gerar teste</Button>
    </section>}

    {result && <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5 text-primary" />Teste gerado</h2>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {([["Usuário", result.username], ["Senha", result.password], ["DNS", result.dns], ["Validade", result.expiresAt ? new Date(result.expiresAt).toLocaleString("pt-BR") : ""], ["Lista M3U", result.m3u]] as const)
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className={k === "Lista M3U" ? "sm:col-span-2" : ""}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="flex items-center gap-2 font-mono break-all">{v}<Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`Copiar ${k}`} onClick={() => copy(v, k)}><Copy className="size-3.5" /></Button></dd>
          </div>)}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => copy(message, "Mensagem")}><Copy className="size-4" />Copiar mensagem</Button>
        <Button asChild><a href={waLink} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />Enviar no WhatsApp</a></Button>
        <Button variant="ghost" onClick={() => { setResult(null); setName(""); setWhatsapp(""); }}>Gerar outro</Button>
      </div>
    </section>}
  </div>;
}

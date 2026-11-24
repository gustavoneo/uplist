import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Zap } from "lucide-react";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { panelCanTrySigma } from "@/lib/panels";
import { sigmaTrial } from "@/lib/sigma-browser";
import { trialDraftName, trialServerName, type TrialResult, type TrialServer } from "@/lib/sigma-trial";
import { usePanelSessions } from "@/components/PanelSessions";
import { QuickPanelTrial } from "@/components/QuickPanelTrial";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = { clientName: string; clientPhone: string; onGenerated: (url: string, name: string) => void };

/** Generates a panel test inside the playlist dialog and hands its list back, so no trip to Gerar Teste is needed. */
export function TrialPlaylistBox({ clientName, clientPhone, onGenerated }: Props) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button type="button" variant="outline" className="w-full border-dashed" onClick={() => setOpen(true)}><Zap className="size-4 text-primary" />Gerar teste no painel e usar aqui</Button>;
  return <TrialPicker clientName={clientName} clientPhone={clientPhone} onGenerated={onGenerated} />;
}

function TrialPicker({ clientName, clientPhone, onGenerated }: Props) {
  const query = useQuery({ queryKey: ["panel-connection-trial"], queryFn: () => getPanelConnection() });
  const { sessions } = usePanelSessions();
  const authorize = useServerFn(prepareSigmaServerChange);
  const [, setHistory] = useCloudStore<unknown[]>("trial-history", []);
  const panels = (query.data ?? []).filter((p) => (p.engine === "sigma" && panelCanTrySigma(p)) || ((p.engine === "koffice" || p.engine === "warez" || p.engine === "progestor") && !!p.connected_at));
  const [panelId, setPanelId] = useState("");
  const [servers, setServers] = useState<TrialServer[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [serverId, setServerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = panels.find((p) => p.id === panelId);
  const quick = panel && panel.engine !== "sigma" ? panel : undefined;
  const session = panel && !quick ? sessions[panel.id] : undefined;
  const server = servers?.find((s) => s.id === serverId);
  const pkg = server?.packages.find((p) => p.id === packageId);

  useEffect(() => {
    setServers(null); setServerId(""); setPackageId(""); setLoadError("");
    if (!panel || !session || quick) return;
    let alive = true;
    authorize({ data: { connectionId: panel.id } })
      .then(({ origin }) => sigmaTrial.servers(origin, session.token))
      .then((l) => { if (alive) setServers(l); }, (e) => { if (alive) setLoadError(e instanceof Error ? e.message : "Não foi possível ler os servidores."); });
    return () => { alive = false; };
  }, [panel?.id, session?.token, authorize]);

  function finish(r: TrialResult, panelName: string, hours: number | null, connections: number) {
    if (!r.m3u) { toast.error("O painel gerou o teste, mas não devolveu a lista. Confira no painel."); return; }
    setHistory((prev) => [{ ...r, id: crypto.randomUUID(), createdAt: new Date().toISOString(), panel: panelName, client: clientName, whatsapp: clientPhone, apps: [], hours, connections }, ...prev].slice(0, 20));
    onGenerated(r.m3u, trialDraftName(r.server || panelName) || "Teste");
    toast.success("Teste gerado — lista preenchida", { description: `Usuário ${r.username}` });
  }

  async function generateSigma() {
    if (!panel || !session || !server || !pkg || busy) return;
    setBusy(true);
    try {
      const { origin } = await authorize({ data: { connectionId: panel.id } });
      const r = await sigmaTrial.create(origin, session.token, {
        server_id: server.id, package_id: pkg.id, connections: pkg.connections,
        ...(pkg.hours ? { trial_hours: pkg.hours } : {}),
        ...(clientName.trim() ? { name: clientName.trim() } : {}), ...(clientPhone.trim() ? { whatsapp: clientPhone } : {}),
      });
      finish({ ...r, server: trialServerName(server.name), pkg: r.pkg || pkg.name }, panel.name, pkg.hours, pkg.connections);
    } catch (e) {
      // Never retried automatically: the panel may already have created the test.
      toast.error(e instanceof Error ? e.message : "Falha ao gerar o teste. Confira no painel antes de tentar de novo.");
    } finally { setBusy(false); }
  }

  const boxRef = useRef<HTMLDivElement>(null);
  // Explicit choices reveal the next field (mobile dialogs scroll inside themselves).
  const revealNext = () => window.setTimeout(() => boxRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 80);
  return <div ref={boxRef} className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
    <p className="flex items-center gap-2 text-sm font-bold"><Zap className="size-4 text-primary" />Gerar teste no painel</p>
    {query.isLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo painéis…</p>
      : !panels.length ? <p className="text-sm text-muted-foreground">Nenhum painel conectado. Conecte em Painéis.</p>
      : <div className="space-y-1"><Label>Painel</Label>
        <Select value={panelId} onValueChange={(v) => { setPanelId(v); revealNext(); }}>
          <SelectTrigger><SelectValue placeholder="Selecione o painel" /></SelectTrigger>
          <SelectContent>{panels.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.engine === "sigma" && !sessions[p.id] ? " (desconectado)" : ""}</SelectItem>)}</SelectContent>
        </Select></div>}
    {quick && <QuickPanelTrial key={quick.id} panel={quick} initialName={clientName} initialPhone={clientPhone} onDone={(r, _c, _p, h) => finish(r, quick.name, h, 1)} />}
    {panel && !quick && !session && <p className="text-sm text-muted-foreground">Conecte este painel em Painéis com usuário e senha.</p>}
    {panel && session && (loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p>
      : !servers ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo servidores…</p>
      : !servers.length ? <p className="text-sm text-muted-foreground">Este painel não tem pacotes de teste.</p>
      : <>
        <div className="space-y-1"><Label>Servidor</Label>
          <Select value={serverId} onValueChange={(v) => { setServerId(v); const s = servers.find((x) => x.id === v); setPackageId(s?.packages.length === 1 ? s.packages[0]?.id ?? "" : ""); revealNext(); }}>
            <SelectTrigger><SelectValue placeholder="Selecione o servidor" /></SelectTrigger>
            <SelectContent className="max-h-72">{servers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select></div>
        {server && <div className="space-y-1"><Label>Pacote de teste</Label>
          <Select value={packageId} onValueChange={(v) => { setPackageId(v); revealNext(); }}>
            <SelectTrigger><SelectValue placeholder="Selecione o pacote" /></SelectTrigger>
            <SelectContent className="max-h-72">{server.packages.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select></div>}
        <Button type="button" className="w-full" disabled={busy || !pkg} onClick={generateSigma}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}Gerar teste</Button>
      </>)}
  </div>;
}

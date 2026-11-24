import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Clock, Loader2, Zap } from "lucide-react";
import { createProgestorTrial, createWarezTrial, listWarezTrialPackages, prepareKofficeTrial } from "@/lib/panels.functions";
import { createKofficeTrial } from "@/lib/koffice-browser";
import { PROGESTOR_FAST_TRIAL_HOURS, KOFFICE_TRIAL_HOURS, WAREZ_TRIAL_HOURS } from "@/lib/panel-trial";
import type { TrialResult } from "@/lib/sigma-trial";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = { initialName?: string; initialPhone?: string; panel: { id: string; name: string; engine: string }; onDone: (r: TrialResult, client: string, phone: string, hours: number) => void };

/** Quick test for K-Office (duration only) and Warez (IPTV package + duration). */
export function QuickPanelTrial({ panel, onDone, initialName = "", initialPhone = "" }: Props) {
  const warez = panel.engine === "warez";
  const progestor = panel.engine === "progestor";
  const createProgestor = useServerFn(createProgestorTrial);
  const listPackages = useServerFn(listWarezTrialPackages);
  const createWarez = useServerFn(createWarezTrial);
  const prepareOffice = useServerFn(prepareKofficeTrial);
  const [packages, setPackages] = useState<{ id: string; name: string }[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [packageId, setPackageId] = useState("");
  const [hours, setHours] = useState("1");
  const [name, setName] = useState(initialName);
  const [whatsapp, setWhatsapp] = useState(initialPhone);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!warez) return;
    let alive = true;
    listPackages({ data: { connectionId: panel.id } }).then((l) => { if (alive) { setPackages(l); setPackageId(l[0]?.id ?? ""); } },
      (e) => { if (alive) setLoadError(e instanceof Error ? e.message : "Não foi possível ler os pacotes."); });
    return () => { alive = false; };
  }, [panel.id, warez, listPackages]);

  async function generate() {
    if (busy || (warez && !packageId)) return;
    setBusy(true);
    try {
      const h = progestor ? PROGESTOR_FAST_TRIAL_HOURS : Number(hours), note = name.trim();
      let r: TrialResult;
      if (progestor) {
        r = await createProgestor({ data: { connectionId: panel.id } });
      } else if (warez) {
        r = await createWarez({ data: { connectionId: panel.id, packageId, hours: h, notes: note } });
        r = { ...r, pkg: packages?.find((p) => p.id === packageId)?.name ?? r.pkg };
      } else {
        const { session } = await prepareOffice({ data: { connectionId: panel.id } });
        r = await createKofficeTrial(session, h, note);
      }
      onDone({ ...r, server: panel.name }, note, whatsapp.trim(), h);
      toast.success("Teste gerado");
    } catch (e) {
      // Never retried automatically: the panel may already have created the test.
      toast.error(e instanceof Error ? e.message : "Falha ao gerar o teste. Confira no painel antes de tentar de novo.");
    } finally { setBusy(false); }
  }

  const options = warez ? WAREZ_TRIAL_HOURS : KOFFICE_TRIAL_HOURS;
  return <section className="w-full min-w-0 max-w-xl space-y-4 rounded-xl border bg-card p-4">
    <h2 className="flex items-center gap-2 font-semibold"><Zap className="size-4 text-primary" />Teste rápido · {warez ? "Warez" : progestor ? "ProGestor" : "K-Office"}</h2>
    {progestor && <p className="text-sm text-muted-foreground">Teste de {PROGESTOR_FAST_TRIAL_HOURS} horas com o pacote padrão do seu ProGestor, em 1 clique.</p>}
    {warez && (loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p>
      : !packages ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo pacotes…</p>
      : <div className="space-y-1"><Label>Pacote IPTV</Label>
        <Select value={packageId} onValueChange={setPackageId}>
          <SelectTrigger><SelectValue placeholder="Selecione o pacote" /></SelectTrigger>
          <SelectContent className="max-h-80">{packages.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
        </Select></div>)}
    {!progestor && <div className="space-y-1"><Label className="flex items-center gap-1"><Clock className="size-3" />Duração do teste</Label>
      <Select value={hours} onValueChange={setHours}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((h) => <SelectItem key={h} value={String(h)}>{h} hora{h > 1 ? "s" : ""}</SelectItem>)}</SelectContent>
      </Select></div>}
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1"><Label>Nome do cliente (opcional)</Label><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
      <div className="space-y-1"><Label>WhatsApp (opcional)</Label><Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" maxLength={30} /></div>
    </div>
    <Button className="w-full" onClick={generate} disabled={busy || (warez && !packageId)}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}Gerar teste
    </Button>
  </section>;
}

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getMasterPixSettings, saveMasterPixSettings } from "@/lib/master-pix.functions";
import { parsePriceCents } from "@/lib/master-pix";
import { RESELLER_PLANS } from "@/lib/reseller";
import { fixedPlanBenefits, planBenefitsSchema, readPlanBenefits } from "@/lib/plan-benefits";
import { MasterWhatsappSettings } from "./MasterWhatsappSettings";

const toText = (c: number | null | undefined) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

export function MasterPixSettings() {
  const read = useServerFn(getMasterPixSettings), save = useServerFn(saveMasterPixSettings);
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["master-pix-settings"], queryFn: () => read() });
  const [enabled, setEnabled] = useState(false);
  const [token, setToken] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({ start: "", pro: "", master: "" });
  const [benefits, setBenefits] = useState<Record<string, string>>({ start: "", pro: "", master: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!q.data) return;
    setEnabled(q.data.enabled);
    setPrices({ start: toText(q.data.price_start_cents), pro: toText(q.data.price_pro_cents), master: toText(q.data.price_master_cents) });
    const saved = readPlanBenefits(q.data.plan_benefits);
    setBenefits({ start: (saved.start ?? []).join("\n"), pro: (saved.pro ?? []).join("\n"), master: (saved.master ?? []).join("\n") });
  }, [q.data]);
  const submit = async () => {
    const cents = Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, parsePriceCents(v)]));
    if (Object.values(cents).some((v) => Number.isNaN(v) || (v !== null && v < 100))) { toast.error("Informe valores a partir de R$ 1,00."); return; }
    const custom = planBenefitsSchema.safeParse(Object.fromEntries(RESELLER_PLANS.map((p) => [p.id, (benefits[p.id] ?? "").split("\n").map((line) => line.trim()).filter(Boolean)])));
    if (!custom.success) { toast.error("Use até 8 benefícios por plano, com no máximo 160 caracteres cada."); return; }
    setBusy(true);
    try {
      await save({ data: { enabled, priceStart: cents["start"] ?? null, pricePro: cents["pro"] ?? null, priceMaster: cents["master"] ?? null, benefits: custom.data, ...(token.trim() ? { token: token.trim() } : {}) } });
      setToken(""); toast.success("Cobrança via Pix salva.");
      await cache.invalidateQueries({ queryKey: ["master-pix-settings"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-lg border p-4 sm:p-5">
    <MasterWhatsappSettings />
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-lg font-bold"><Wallet className="h-5 w-5 text-primary" />Cobrar meus clientes via Pix</h2>
        <p className="mt-1 text-sm text-muted-foreground">O cliente paga direto no seu Mercado Pago e o plano é liberado na hora, usando os créditos da sua carteira. Sem créditos suficientes, o Pix fica bloqueado e o cliente vê seu WhatsApp.</p></div>
      <label className="flex items-center gap-2 text-sm font-semibold"><Switch checked={enabled} onCheckedChange={setEnabled} disabled={q.isPending} />{enabled ? "Ativo" : "Pausado"}</label>
    </div>
    {q.isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar a cobrança. Tente abrir esta tela novamente.</p>}
    <fieldset disabled={q.isPending || q.isError || busy} className="space-y-4 disabled:opacity-60">
    <div className="space-y-1.5">
      <Label htmlFor="mp-token">Access Token de produção do Mercado Pago</Label>
      <Input id="mp-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={q.data?.token_hint ? `Token salvo (${q.data.token_hint}) — cole outro para trocar` : "APP_USR-..."} />
      <p className="text-xs text-muted-foreground">Mercado Pago → Suas integrações → sua aplicação → Credenciais de produção. Fica guardado criptografado.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {RESELLER_PLANS.map((p) => <div key={p.id} className="min-w-0 space-y-3 rounded-lg border bg-card p-3 text-card-foreground">
        <Label htmlFor={`price-${p.id}`}>{p.label} · {p.credits} crédito{p.credits > 1 ? "s" : ""}</Label>
        <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
          <Input id={`price-${p.id}`} inputMode="decimal" className="pl-9" value={prices[p.id] ?? ""} onChange={(e) => setPrices((s) => ({ ...s, [p.id]: e.target.value }))} placeholder="Não oferecer" /></div>
        <ul className="space-y-2 text-xs text-muted-foreground">{fixedPlanBenefits(p.id).map((text) => <li key={text} className="flex items-start gap-1.5"><Check className="h-3.5 w-3.5 shrink-0 text-primary" /><span>{text}</span></li>)}</ul>
        <div className="space-y-1.5"><Label htmlFor={`benefits-${p.id}`}>Benefícios adicionais · {p.label}</Label>
          <Textarea id={`benefits-${p.id}`} value={benefits[p.id] ?? ""} onChange={(e) => setBenefits((s) => ({ ...s, [p.id]: e.target.value }))} rows={4} placeholder="Suporte prioritário&#10;Grupo exclusivo de clientes" aria-describedby="plan-benefits-note" /></div>
      </div>)}
    </div>
    <p id="plan-benefits-note" className="text-xs text-muted-foreground">Um benefício por linha, até 8 por plano. Os limites de aparelhos e troca de DNS são definidos pelo UpLIST e não mudam com esses textos.</p>
    <Button onClick={submit} disabled={busy || q.isPending || q.isError}>{busy && <Loader2 className="animate-spin" />}Salvar cobrança</Button>
    </fieldset>
  </section>;
}

import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Save, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { creditPricingInput, RESELLER_PLANS, type CreditPricing } from "@/lib/reseller";
import { saveCreditPricing } from "@/lib/owner-settings.functions";

export function CreditPricingEditor({ pricing }: { pricing: CreditPricing }) {
  const [price, setPrice] = useState((pricing.unitPriceCents / 100).toFixed(2).replace(".", ","));
  const [tiers, setTiers] = useState(pricing.discountTiers.map((t) => ({ minCredits: String(t.minCredits), percent: String(t.percent) })));
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveCreditPricing);
  const cache = useQueryClient();
  const parsed = creditPricingInput.safeParse({ unitPriceCents: Math.round(Number(price.replace(",", ".")) * 100), discountTiers: tiers.map((t) => ({ minCredits: Number(t.minCredits), percent: Number(t.percent) })) });
  const valid = parsed.success && /^\d+(?:[.,]\d{1,2})?$/.test(price.trim()) && tiers.every((t) => /^\d+$/.test(t.minCredits) && /^\d+$/.test(t.percent));
  const change = (index: number, field: "minCredits" | "percent", value: string) => setTiers((rows) => rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  return <form className="space-y-4 text-foreground" onSubmit={async (event) => {
    event.preventDefault();
    if (busy || !valid || !parsed.success) return;
    setBusy(true);
    try {
      await save({ data: parsed.data });
      await Promise.all([cache.invalidateQueries({ queryKey: ["owner-settings-status"] }), cache.invalidateQueries({ queryKey: ["owner-resellers"] }), cache.invalidateQueries({ queryKey: ["master-panel"] })]);
      toast.success("Tabela de créditos salva.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }}>
    <div className="space-y-2"><label htmlFor="default-credit-price" className="text-sm font-medium">Preço padrão de 1 crédito (R$)</label><Input className="text-foreground" id="default-credit-price" inputMode="decimal" value={price} disabled={busy} onChange={(e) => setPrice(e.target.value)} /></div>
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Descontos por quantidade</h3>
      {tiers.map((tier, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <div className="min-w-0 space-y-1"><label htmlFor={`tier-min-${index}`} className="text-xs text-muted-foreground">A partir de (créditos)</label><Input className="text-foreground" id={`tier-min-${index}`} type="number" min={1} step={1} value={tier.minCredits} disabled={busy} onChange={(e) => change(index, "minCredits", e.target.value)} /></div>
        <div className="min-w-0 space-y-1"><label htmlFor={`tier-percent-${index}`} className="text-xs text-muted-foreground">Desconto (%)</label><Input className="text-foreground" id={`tier-percent-${index}`} type="number" min={0} max={99} step={1} value={tier.percent} disabled={busy} onChange={(e) => change(index, "percent", e.target.value)} /></div>
        <Button type="button" size="icon" variant="ghost" title="Remover faixa" aria-label={`Remover faixa ${index + 1}`} disabled={busy} onClick={() => setTiers((rows) => rows.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
      </div>)}
      <Button type="button" variant="outline" size="sm" disabled={busy || tiers.length >= 10} onClick={() => { const last = tiers.at(-1); setTiers([...tiers, { minCredits: String(Number(last?.minCredits ?? 0) + 100), percent: last?.percent ?? "0" }]); }}><Plus className="h-4 w-4" />Adicionar faixa</Button>
    </div>
    {!valid && <p role="alert" className="text-sm text-destructive">Informe um preço positivo, quantidades crescentes e descontos de 0 a 99%, sem reduzir o desconto nas faixas seguintes.</p>}
    <p className="text-xs text-muted-foreground">Preços personalizados por Master têm prioridade. Os descontos valem para todos os Masters. Pedidos já gerados não mudam.</p>
    <p className="text-xs text-muted-foreground">Custo dos planos: {RESELLER_PLANS.map((p) => `${p.label} ${p.credits} crédito${p.credits > 1 ? "s" : ""}`).join(" · ")}</p>
    <Button type="submit" disabled={busy || !valid}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Salvar tabela</Button>
  </form>;
}
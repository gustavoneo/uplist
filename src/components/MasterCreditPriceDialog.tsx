import { useState } from "react";
import { Coins, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_CREDIT_UNIT_CENTS, creditPriceTiersSchema, masterCreditPriceInput, type CreditPriceTier } from "@/lib/reseller";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";

const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const toCents = (v: string) => /^\d+(?:[.,]\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v.trim().replace(",", ".")) * 100) : NaN;
const SAMPLE = [{ q: "10", p: "14,00" }, { q: "25", p: "13,00" }, { q: "50", p: "12,00" }, { q: "100", p: "11,00" }];

export function MasterCreditPriceDialog({ master, onClose, onSave, defaultUnitPriceCents = DEFAULT_CREDIT_UNIT_CENTS }: {
  defaultUnitPriceCents?: number;
  master: { id: string; email: string | null; customCreditUnitPriceCents: number | null; customCreditTiers: CreditPriceTier[] };
  onClose: () => void;
  onSave: (data: { masterId: string; unitPriceCents: number | null; priceTiers?: CreditPriceTier[] | undefined }) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<"single" | "table">(master.customCreditTiers.length ? "table" : "single");
  const [value, setValue] = useState(master.customCreditUnitPriceCents === null || master.customCreditTiers.length ? "" : money(master.customCreditUnitPriceCents));
  const [rows, setRows] = useState(master.customCreditTiers.length ? master.customCreditTiers.map((t) => ({ q: String(t.minCredits), p: money(t.unitPriceCents) })) : SAMPLE);
  const [busy, setBusy] = useState(false);
  const empty = !value.trim();
  const cents = empty ? null : toCents(value);
  const single = masterCreditPriceInput.safeParse({ masterId: master.id, unitPriceCents: cents });
  const tiers = creditPriceTiersSchema.safeParse(rows.map((r) => ({ minCredits: Number(r.q), unitPriceCents: toCents(r.p) })));
  const valid = mode === "single" ? single.success : tiers.success && rows.length > 0;
  const submit = async () => {
    if (busy || !valid) return;
    setBusy(true);
    try {
      const ok = mode === "table" && tiers.success ? await onSave({ masterId: master.id, unitPriceCents: tiers.data[0]?.unitPriceCents ?? null, priceTiers: tiers.data }) : single.success ? await onSave(single.data) : false;
      if (ok) onClose();
    } finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Preço do crédito</DialogTitle><DialogDescription className="break-words">{master.email ?? "Master"}</DialogDescription></DialogHeader>
      <div className="grid grid-cols-2 gap-2" role="tablist">
        <Button type="button" role="tab" aria-selected={mode === "single"} variant={mode === "single" ? "default" : "outline"} onClick={() => setMode("single")}>Preço único</Button>
        <Button type="button" role="tab" aria-selected={mode === "table"} variant={mode === "table" ? "default" : "outline"} onClick={() => setMode("table")}>Tabela por quantidade</Button>
      </div>
      <form id="master-price-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {mode === "single" ? <>
          <div className="space-y-2"><label htmlFor="master-unit-price" className="text-sm font-medium">Valor de 1 crédito (R$)</label>
            <Input id="master-unit-price" inputMode="decimal" value={value} disabled={busy} aria-invalid={!valid} onChange={(e) => setValue(e.target.value)} placeholder={money(defaultUnitPriceCents)} />
            {!valid && <p role="alert" className="text-sm text-destructive">Informe um valor maior que zero com até duas casas decimais.</p>}
          </div>
          <p className="text-sm text-muted-foreground">Padrão: {formatCreditPrice(defaultUnitPriceCents)} por crédito. Os descontos da tabela padrão se aplicam. Pedidos já gerados não mudam.</p>
          <Button type="button" variant="ghost" disabled={busy || empty} onClick={() => setValue("")}><RotateCcw className="h-4 w-4" />Usar preço padrão</Button>
        </> : <>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-medium text-muted-foreground"><span>A partir de (créditos)</span><span>Valor por crédito (R$)</span><span className="w-9" /></div>
          {rows.map((r, i) => <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <Input aria-label={`Quantidade da faixa ${i + 1}`} inputMode="numeric" value={r.q} disabled={busy} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} />
            <Input aria-label={`Valor da faixa ${i + 1}`} inputMode="decimal" value={r.p} disabled={busy} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, p: e.target.value } : x))} />
            <Button type="button" size="icon" variant="ghost" aria-label={`Remover faixa ${i + 1}`} disabled={busy || rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>)}
          {!valid && <p role="alert" className="text-sm text-destructive">Use quantidades crescentes e valores maiores que zero.</p>}
          <Button type="button" variant="outline" disabled={busy || rows.length >= 10} onClick={() => setRows([...rows, { q: "", p: "" }])}><Plus className="h-4 w-4" />Adicionar faixa</Button>
          <p className="text-sm text-muted-foreground">O Master paga o valor da faixa alcançada por crédito (abaixo da primeira faixa, vale o valor dela). Os descontos percentuais não se somam. Pedidos já gerados não mudam.</p>
        </>}
      </form>
      <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" form="master-price-form" disabled={busy || !valid}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}Salvar preço</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

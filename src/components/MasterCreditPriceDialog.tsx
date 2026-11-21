import { useState } from "react";
import { Coins, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_CREDIT_UNIT_CENTS, masterCreditPriceInput } from "@/lib/reseller";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";

export function MasterCreditPriceDialog({ master, onClose, onSave, defaultUnitPriceCents = DEFAULT_CREDIT_UNIT_CENTS }: {
  defaultUnitPriceCents?: number;
  master: { id: string; email: string | null; customCreditUnitPriceCents: number | null };
  onClose: () => void;
  onSave: (data: { masterId: string; unitPriceCents: number | null }) => Promise<boolean>;
}) {
  const [value, setValue] = useState(master.customCreditUnitPriceCents === null ? "" : (master.customCreditUnitPriceCents / 100).toFixed(2).replace(".", ","));
  const [busy, setBusy] = useState(false);
  const empty = !value.trim();
  const cents = empty ? null : Math.round(Number(value.replace(",", ".")) * 100);
  const parsed = masterCreditPriceInput.safeParse({ masterId: master.id, unitPriceCents: cents });
  const valid = parsed.success && (empty || /^\d+(?:[.,]\d{1,2})?$/.test(value.trim()));
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>Preço do crédito</DialogTitle><DialogDescription className="break-words">{master.email ?? "Master"}</DialogDescription></DialogHeader>
      <form id="master-price-form" className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !valid || !parsed.success) return;
        setBusy(true);
        try { if (await onSave(parsed.data)) onClose(); } finally { setBusy(false); }
      }}>
        <div className="space-y-2"><label htmlFor="master-unit-price" className="text-sm font-medium">Valor de 1 crédito (R$)</label>
          <Input id="master-unit-price" inputMode="decimal" value={value} disabled={busy} aria-invalid={!valid} onChange={(e) => setValue(e.target.value)} placeholder={(defaultUnitPriceCents / 100).toFixed(2).replace(".", ",")} />
          {!valid && <p role="alert" className="text-sm text-destructive">Informe um valor maior que zero com até duas casas decimais.</p>}
        </div>
        <p className="text-sm text-muted-foreground">Padrão: {formatCreditPrice(defaultUnitPriceCents)} por crédito. Os descontos da tabela padrão se aplicam. Pedidos já gerados não mudam.</p>
        <Button type="button" variant="ghost" disabled={busy || empty} onClick={() => setValue("")}><RotateCcw className="h-4 w-4" />Usar preço padrão</Button>
      </form>
      <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" form="master-price-form" disabled={busy || !valid}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}Salvar preço</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
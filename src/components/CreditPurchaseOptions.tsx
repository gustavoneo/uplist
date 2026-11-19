import { useState } from "react";
import { Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CREDIT_PACKAGES, MAX_CREDIT_QUANTITY, creditQuantityInput, creditDiscountPercent, creditPackageCents } from "@/lib/reseller";

export const formatCreditPrice = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function CreditPurchaseOptions({ disabled, onSelect, pix = false }: { disabled: boolean; onSelect: (credits: number) => void; pix?: boolean }) {
  const [quantity, setQuantity] = useState("200");
  const parsed = creditQuantityInput.safeParse(quantity.trim() ? Number(quantity) : 0);
  const credits = parsed.success ? parsed.data : null;
  const discount = credits === null ? 0 : creditDiscountPercent(credits);
  return <section className="dashboard-credit-options space-y-5">
    <h2 className="text-lg font-bold">Comprar créditos</h2>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{CREDIT_PACKAGES.map((count) => <article key={count} className="space-y-3 rounded-lg border bg-card p-4">
      <h3 className="font-bold">{count} créditos</h3><p>{formatCreditPrice(creditPackageCents(count))}</p>
      <Button className="w-full" disabled={disabled} onClick={() => onSelect(count)}><Coins className="h-4 w-4" />{pix ? "Comprar" : "Solicitar"}</Button>
    </article>)}</div>
    <form className="space-y-4 border-y py-5" onSubmit={(event) => { event.preventDefault(); if (credits !== null && !disabled) onSelect(credits); }}>
      <h3 className="font-semibold">Quantidade personalizada</h3>
      <div className="grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2"><label htmlFor="custom-credits" className="text-sm font-medium">Quantidade de créditos</label>
          <Input id="custom-credits" type="number" inputMode="numeric" min={1} max={MAX_CREDIT_QUANTITY} step={1} required disabled={disabled} value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-invalid={!parsed.success} aria-describedby={!parsed.success ? "credit-quantity-error" : undefined} />
          {!parsed.success && <p id="credit-quantity-error" role="alert" className="text-sm text-destructive">{parsed.error.issues[0]?.message}</p>}
          <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-muted-foreground"><p>200 ou mais · 10%</p><p>300 ou mais · 15%</p><p>500 ou mais · 20%</p><p>1.000 ou mais · 30%</p></div>
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          {credits !== null && <><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Valor sem desconto</span><span>{formatCreditPrice(credits * 1500)}</span></div>
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Desconto {discount}%</span><strong className="text-primary">− {formatCreditPrice(credits * 1500 - creditPackageCents(credits))}</strong></div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-3"><span className="font-medium">Total</span><strong className="break-all text-2xl tabular-nums">{formatCreditPrice(creditPackageCents(credits))}</strong></div></>}
          <Button type="submit" className="w-full" disabled={disabled || credits === null}><Coins className="h-4 w-4" />{pix ? "Comprar via Pix" : "Solicitar créditos"}</Button>
        </div>
      </div>
    </form>
    <p className="text-sm text-muted-foreground">{pix ? "Pix Mercado Pago. Créditos liberados após confirmação do pagamento." : "Pagamento diretamente ao Owner. Créditos liberados após confirmação do recebimento."}</p>
  </section>;
}
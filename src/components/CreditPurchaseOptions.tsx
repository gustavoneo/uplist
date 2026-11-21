import { useState } from "react";
import { Coins, ArrowUpRight, ScanLine, SlidersHorizontal, BadgePercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CREDIT_PACKAGES, MAX_CREDIT_QUANTITY, creditQuantityInput, creditDiscountPercent, DEFAULT_CREDIT_UNIT_CENTS, DEFAULT_DISCOUNT_TIERS, creditOrderCents, tierUnitPrice, type CreditPriceTier } from "@/lib/reseller";

export const formatCreditPrice = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function CreditPurchaseOptions({ disabled, onSelect, pix = false, unitPriceCents = DEFAULT_CREDIT_UNIT_CENTS, discountTiers = DEFAULT_DISCOUNT_TIERS, priceTiers = [] }: { priceTiers?: CreditPriceTier[]; disabled: boolean; onSelect: (credits: number) => void; pix?: boolean; unitPriceCents?: number; discountTiers?: typeof DEFAULT_DISCOUNT_TIERS }) {
  const tiered = priceTiers.length > 0;
  const total = (n: number) => creditOrderCents(n, unitPriceCents, discountTiers, priceTiers);
  const packages = tiered ? priceTiers.map((t) => t.minCredits) : [...CREDIT_PACKAGES];
  const [quantity, setQuantity] = useState(tiered ? String(priceTiers[0]?.minCredits ?? 10) : "200");
  const parsed = creditQuantityInput.safeParse(quantity.trim() ? Number(quantity) : 0);
  const credits = parsed.success ? parsed.data : null;
  const discount = credits === null ? 0 : creditDiscountPercent(credits, discountTiers);
  return <section className="dashboard-credit-options space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Comprar créditos</h2>{pix && <span className="flex items-center gap-2 text-xs font-semibold text-primary"><ScanLine className="h-4 w-4" />Pagamento via Pix</span>}</div>
    <div className="credit-package-grid grid grid-cols-2 gap-3 lg:grid-cols-5">{packages.map((count) => <article key={count} className="credit-package flex min-w-0 flex-col rounded-lg border bg-card p-4">
      <Coins className="mb-5 h-5 w-5 text-primary" /><h3><strong className="text-3xl tabular-nums">{count}</strong><span className="mt-1 block text-sm text-muted-foreground">créditos</span></h3><p className="mb-5 mt-4 font-semibold tabular-nums">{formatCreditPrice(total(count))}</p>{tiered && <p className="-mt-4 mb-4 text-xs text-muted-foreground">{formatCreditPrice(tierUnitPrice(count, priceTiers))} / crédito</p>}
      <Button variant="outline" className="mt-auto w-full justify-between" disabled={disabled} onClick={() => onSelect(count)}>{pix ? "Comprar" : "Solicitar"}<ArrowUpRight className="h-4 w-4" /></Button>
    </article>)}</div>
    <form className="credit-custom space-y-4 border-y py-5" onSubmit={(event) => { event.preventDefault(); if (credits !== null && !disabled) onSelect(credits); }}>
      <h3 className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4 text-primary" />Quantidade personalizada</h3>
      <div className="grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2"><label htmlFor="custom-credits" className="text-sm font-medium">Quantidade de créditos</label>
          <Input id="custom-credits" type="number" inputMode="numeric" min={1} max={MAX_CREDIT_QUANTITY} step={1} required disabled={disabled} value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-invalid={!parsed.success} aria-describedby={!parsed.success ? "credit-quantity-error" : undefined} />
          {!parsed.success && <p id="credit-quantity-error" role="alert" className="text-sm text-destructive">{parsed.error.issues[0]?.message}</p>}
          {tiered ? <div className="credit-discounts grid grid-cols-2 gap-2 pt-2 text-xs text-muted-foreground">{priceTiers.map((t) => <p key={t.minCredits} data-active={credits !== null && tierUnitPrice(credits, priceTiers) === t.unitPriceCents}><BadgePercent className="h-4 w-4" /><span>{t.minCredits.toLocaleString("pt-BR")}+ <strong>{formatCreditPrice(t.unitPriceCents)}</strong></span></p>)}</div> : <div className="credit-discounts grid grid-cols-2 gap-2 pt-2 text-xs text-muted-foreground">{discountTiers.map(({ minCredits, percent }) => <p key={minCredits} data-active={discount === percent}><BadgePercent className="h-4 w-4" /><span>{minCredits.toLocaleString("pt-BR")}+ <strong>{percent}%</strong></span></p>)}</div>}
        </div>
        <div className="min-w-0 space-y-3" aria-live="polite">
          {credits !== null && <>{tiered ? <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Valor por crédito</span><span>{formatCreditPrice(tierUnitPrice(credits, priceTiers))}</span></div> : <><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Valor sem desconto</span><span>{formatCreditPrice(credits * unitPriceCents)}</span></div>
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">Desconto {discount}%</span><strong className="text-primary">− {formatCreditPrice(credits * unitPriceCents - total(credits))}</strong></div></>}
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t pt-3"><span className="font-medium">Total</span><strong className="break-all text-2xl tabular-nums">{formatCreditPrice(total(credits))}</strong></div></>}
          <Button type="submit" className="w-full" disabled={disabled || credits === null}><Coins className="h-4 w-4" />{pix ? "Comprar via Pix" : "Solicitar créditos"}</Button>
        </div>
      </div>
    </form>
    <p className="text-sm text-muted-foreground">{pix ? "Pix Mercado Pago. Créditos liberados após confirmação do pagamento." : "Pagamento diretamente ao Owner. Créditos liberados após confirmação do recebimento."}</p>
  </section>;
}
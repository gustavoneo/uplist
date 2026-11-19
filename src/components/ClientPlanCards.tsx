import { Check, Loader2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";
import { fixedPlanBenefits, type PlanBenefits } from "@/lib/plan-benefits";
import { RESELLER_PLANS } from "@/lib/reseller";

export function ClientPlanCards({ plans, benefits = {}, busy, onPay }: {
  plans: { plan: string; price_cents: number | null; available: boolean }[];
  benefits?: PlanBenefits;
  busy: string | null;
  onPay: (plan: string) => void;
}) {
  return <div className="grid min-w-0 gap-3 md:grid-cols-3">
    {RESELLER_PLANS.map((plan) => {
      const offer = plans.find((p) => p.plan === plan.id);
      if (!offer?.price_cents) return null;
      return <article key={plan.id} className="flex min-w-0 flex-col rounded-lg border bg-card p-4 text-card-foreground">
        <h3 className="text-lg font-bold">UpLIST {plan.label}</h3>
        <div className="mt-3 border-b pb-4"><strong className="block text-2xl text-primary">{formatCreditPrice(offer.price_cents)}</strong><span className="text-xs text-muted-foreground">30 dias</span></div>
        <ul className="my-4 flex-1 space-y-3 text-sm">
          {[...fixedPlanBenefits(plan.id), ...(benefits[plan.id] ?? [])].map((benefit, index) => <li key={index} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 break-words [overflow-wrap:anywhere]">{benefit}</span></li>)}
        </ul>
        <Button className="h-auto min-h-10 w-full whitespace-normal" variant={plan.id === "pro" ? "default" : "outline"} disabled={!offer.available || !!busy} onClick={() => onPay(plan.id)}>
          {busy === plan.id ? <Loader2 className="animate-spin" /> : <QrCode />} {offer.available ? "Pagar via Pix" : "Pix indisponível"}
        </Button>
      </article>;
    })}
  </div>;
}
import { Check } from "lucide-react";
import { RESELLER_PLANS } from "@/lib/reseller";
import { planFor } from "@/lib/license-plans";

export function ResellerPlanSummary() {
  return <section className="dashboard-plan-summary space-y-3">
    <h2 className="text-lg font-bold">Planos UpLIST</h2>
    <div className="grid min-w-0 gap-3 lg:grid-cols-3">{RESELLER_PLANS.map((plan) => {
      const cap = planFor(plan.id, false).macs;
      const features = [Number.isFinite(cap) ? `Até ${cap} aparelhos (TVs/MACs) cadastrados` : "Aparelhos (TVs/MACs) ilimitados", Number.isFinite(cap) ? `Troca de DNS em massa para até ${cap} TVs` : "Troca de DNS em massa ilimitada", plan.id === "start" ? "Suporte a todos os players integrados disponíveis" : plan.id === "pro" ? "Suporte prioritário" : "Todos os recursos e atualizações inclusos"];
      return <article key={plan.id} className="min-w-0 space-y-4 rounded-lg border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="font-bold">UpLIST {plan.label}</h3><p className="font-semibold text-primary">{plan.credits} crédito{plan.credits > 1 ? "s" : ""}</p></div>
        <ul className="space-y-2 text-sm text-muted-foreground">{features.map((feature) => <li key={feature} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{feature}</span></li>)}</ul>
        <p className="border-t pt-3 text-xs text-muted-foreground">Ativação ou renovação · 30 dias</p>
      </article>;
    })}</div>
  </section>;
}
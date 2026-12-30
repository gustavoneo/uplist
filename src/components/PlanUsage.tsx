import { Button } from "@/components/ui/button";
import { usePlan, useCommercialAccount } from "@/hooks/use-trial";
import { CommercialSubscriptionButton } from "@/components/CommercialSubscriptionButton";
import { planUsage } from "@/lib/license-plans";
import type { Client } from "@/lib/clients";
import { useRenewalsEnabled } from "./RenewalsAvailability";
import { RenewalPaymentLink } from "./RenewalPaymentLink";

/** Usage bar for the current plan; hidden when the plan has no MAC cap. */
export function PlanUsage({ clients = [], macs }: { clients?: Client[]; macs?: number }) {
  const enabled = useRenewalsEnabled();
  const plan = usePlan();
  const { commercial } = useCommercialAccount();
  if (!Number.isFinite(plan.macs)) return null;
  const used = macs ?? planUsage(clients).macs;
  const pct = Math.min(100, Math.round((used / plan.macs) * 100));
  const tone = pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-primary";
  return (
    <div className="panel flex flex-wrap items-center gap-3 p-4">
      <div className="min-w-48 flex-1">
        <div className="mb-1 flex justify-between text-sm">
          <span className="font-semibold">Plano {plan.label}</span>
          <span className="text-muted-foreground">{used} de {plan.macs} MACs</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={`h-full ${tone} transition-all`} style={{ width: `${pct}%` }} />
        </div>
      </div>
      {pct >= 80 && (
        commercial ? (
          <CommercialSubscriptionButton />
        ) : (
          <Button disabled={!enabled} asChild size="sm" className="bg-cta text-primary-foreground">
            <RenewalPaymentLink>{plan.id === "trial" ? "Ativar assinatura" : "Fazer upgrade"}</RenewalPaymentLink>
          </Button>
        )
      )}
    </div>
  );
}

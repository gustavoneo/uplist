import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { readOwnerSettingsStatus } from "@/lib/owner-settings.functions";
import { CreditPricingEditor } from "@/components/CreditPricingEditor";
import { resaleHead } from "@/lib/resale-workspace";
const options = queryOptions({ queryKey: ["owner-settings-status"], queryFn: () => readOwnerSettingsStatus() });
export const Route = createFileRoute("/_authenticated/rede-revenda/precos")({ head: () => resaleHead("Tabela de créditos"), loader: ({ context }) => context.queryClient.ensureQueryData(options), component: PricingPage });
function PricingPage() {
  const { data } = useSuspenseQuery(options);
  return <div className="dashboard-workspace network-workspace resale-workspace master-refresh"><header className="mb-6"><p className="dashboard-kicker">Gestão comercial</p><h1>Tabela de créditos</h1></header><div className="max-w-2xl"><CreditPricingEditor pricing={data.creditPricing} /></div></div>;
}

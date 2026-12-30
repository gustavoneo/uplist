import { Link } from "@tanstack/react-router";
import { Lock, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCommercialAccount } from "@/hooks/use-trial";
import { TRIAL_LIMITS } from "@/lib/clients";
import { CommercialSubscriptionButton } from "@/components/CommercialSubscriptionButton";
import { useRenewalsEnabled } from "./RenewalsAvailability";
import { RenewalPaymentLink } from "./RenewalPaymentLink";

export function TrialLocked() {
  const enabled = useRenewalsEnabled();
  const { commercial } = useCommercialAccount();
  if (commercial) {
    return (
      <div className="grid min-h-[60vh] place-items-center p-4">
        <section className="max-w-md space-y-4 text-center">
          <h1 className="text-2xl font-bold">Limite do plano comercial</h1>
          <p>Fale com seu Master para ajustar seu plano.</p>
          <CommercialSubscriptionButton />
        </section>
      </div>
    );
  }
  return (
    <div className="grid min-h-[60vh] place-items-center p-4">
      <div className="panel w-full max-w-md p-8 text-center">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-extrabold">Limite do teste grátis atingido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Você já usou os {TRIAL_LIMITS.people} clientes ou {TRIAL_LIMITS.macs} MACs do teste. Ative sua assinatura para liberar clientes e playlists sem limite. Enquanto isso, o teste de listas M3U continua liberado.
        </p>
        <Button disabled={!enabled} asChild className="mt-6 w-full bg-cta text-primary-foreground">
          <RenewalPaymentLink>Ativar assinatura (Pix)</RenewalPaymentLink>
        </Button>
        <Button asChild variant="outline" className="mt-2 w-full">
          <Link to="/m3u"><Radar className="h-4 w-4" /> Testar listas M3U</Link>
        </Button>
      </div>
    </div>
  );
}

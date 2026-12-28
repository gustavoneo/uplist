import { CalendarDays, CreditCard, ExternalLink, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { subscriptionDetails, type LicenseState } from "@/lib/license";
import { isDirectLicense } from "@/lib/commercial-license";
import { ClientPixRenewal } from "@/components/ClientPixRenewal";
import { RenewalsNotice } from "./RenewalsAvailability";
import { RenewalPaymentLink } from "./RenewalPaymentLink";

export function MySubscription({ license, open, onOpenChange }: { license: LicenseState | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const details = license ? subscriptionDetails(license) : null;
  const days = details?.days;
  const direct = isDirectLicense(license);
  const status = details?.lifetime ? "Plano vitalício — não requer renovação"
    : details?.tone === "expired" ? "Assinatura vencida"
    : details?.tone === "pending" ? "Pagamento pendente"
    : days === null || days === undefined ? "Validade indisponível"
    : days <= 3 ? `Vence em ${days} ${days === 1 ? "dia" : "dias"}!`
    : `Faltam ${days} dias`;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent aria-describedby={undefined} className={license?.model === "commercial_reseller" ? "grid-cols-[minmax(0,1fr)] sm:rounded-lg sm:max-w-4xl" : "sm:rounded-lg"}>
      <div className="flex min-w-0 items-center gap-3 pr-9">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><CreditCard className="h-6 w-6" /></span>
        <DialogTitle className="text-xl font-extrabold tracking-normal">Minha Assinatura</DialogTitle>
      </div>
      <div className="space-y-5 py-2">
        <RenewalsNotice enabled={license?.renewals_enabled !== false} />
        <span className="inline-flex max-w-full break-words rounded-md border border-primary/20 bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary">{license?.plan_name || (license?.trial ? "Teste grátis" : "Plano não informado")}</span>
        <div className="space-y-3">
          <span className="subscription-status inline-flex rounded-md border px-3 py-2 text-sm font-bold" data-tone={details?.tone ?? "normal"}>{status}</span>
          {details?.date && !details.lifetime && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" />Validade: até {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(details.date))}</p>}
          {license?.offline && <p role="status" className="text-sm text-muted-foreground">Central indisponível. Exibindo a última consulta.</p>}
          {!direct && <><p className="text-sm">Aparelhos: {license?.deviceLimit ?? "Ilimitados"}</p><p className="break-words text-sm">Master responsável: {license?.masterContact ?? "Consulte sua área comercial"}</p>{license?.model === "commercial_reseller" ? <ClientPixRenewal /> : <p className="text-sm text-muted-foreground">Para renovar, fale diretamente com seu Master.</p>}</>}
        </div>
      </div>
      {direct && !details?.lifetime && (details?.renewalUrl ? <Button asChild size="lg" className="h-auto min-h-11 w-full whitespace-normal py-3">
        <RenewalPaymentLink href={details.renewalUrl}><Zap aria-hidden="true" />Gerenciar Plano / Adiantar Pagamento<ExternalLink aria-hidden="true" /></RenewalPaymentLink>
      </Button> : <><Button disabled className="h-auto min-h-11 w-full whitespace-normal py-3"><Zap aria-hidden="true" />Gerenciar Plano / Adiantar Pagamento</Button><p role="status" className="text-sm text-muted-foreground">Link de pagamento indisponível no momento.</p></>)}
    </DialogContent>
  </Dialog>;
}
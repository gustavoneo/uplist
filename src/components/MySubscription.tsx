import { CalendarDays, CreditCard, ExternalLink, QrCode, Receipt } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { subscriptionDetails, type LicenseState } from "@/lib/license";
import { isDirectLicense } from "@/lib/commercial-license";
import { ClientPixRenewal } from "@/components/ClientPixRenewal";
import { DirectPixRenewal } from "@/components/DirectPixRenewal";
import { RenewalsNotice } from "./RenewalsAvailability";
import { formatBrl } from "@/lib/license-plans";
import { publicSubscriptionPath } from "@/lib/public-billing";

export function MySubscription({
  license,
  open,
  onOpenChange,
}: {
  license: LicenseState | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const details = license ? subscriptionDetails(license) : null;
  const days = details?.days;
  const direct = isDirectLicense(license);
  const publicPath = direct ? publicSubscriptionPath(license?.public_token) : null;
  const canOpenPublicCheckout =
    direct &&
    Boolean(publicPath) &&
    !details?.lifetime &&
    license?.renewals_enabled !== false &&
    license?.status !== "cancelled";

  const status = details?.lifetime
    ? "Plano vitalício — não requer renovação"
    : license?.status === "cancelled"
      ? "Assinatura cancelada"
      : license?.status === "blocked"
        ? "Assinatura suspensa"
        : details?.tone === "expired"
          ? "Assinatura vencida"
          : details?.tone === "pending"
            ? "Pagamento pendente"
            : days === null || days === undefined
              ? "Validade indisponível"
              : days === 0
                ? "Vence hoje!"
                : days <= 3
                  ? `Vence em ${days} ${days === 1 ? "dia" : "dias"}!`
                  : `Faltam ${days} dias`;

  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className={
          !canOpenPublicCheckout && (direct || license?.model === "commercial_reseller")
            ? "grid-cols-[minmax(0,1fr)] sm:max-w-4xl sm:rounded-lg"
            : "sm:max-w-lg sm:rounded-lg"
        }
      >
        <div className="flex min-w-0 items-center gap-3 pr-9">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <CreditCard className="h-6 w-6" />
          </span>
          <DialogTitle className="text-xl font-extrabold tracking-normal">
            Minha Assinatura
          </DialogTitle>
        </div>

        <div className="space-y-5 py-2">
          <RenewalsNotice enabled={license?.renewals_enabled !== false} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full break-words rounded-md border border-primary/20 bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary">
              {license?.plan_name || (license?.trial ? "Teste grátis" : "Plano não informado")}
            </span>
            {direct && typeof license?.amount_cents === "number" && license.amount_cents > 0 && !license.trial && (
              <span className="inline-flex rounded-md border bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums text-muted-foreground">
                {formatBrl(license.amount_cents)} / mês
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            <span
              className="subscription-status inline-flex rounded-md border px-3 py-2 text-sm font-bold"
              data-tone={details?.tone ?? "normal"}
            >
              {status}
            </span>
            {details?.date && !details.lifetime && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarDays className="h-4 w-4 shrink-0" />
                Vencimento: {fmtDate(details.date)}
                {typeof days === "number" && days >= 0 && (
                  <span className="tabular-nums font-semibold text-foreground">
                    ({days === 0 ? "vence hoje" : days === 1 ? "1 dia restante" : `${days} dias restantes`})
                  </span>
                )}
              </p>
            )}
            {direct && license?.last_payment_at && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Receipt className="h-4 w-4 shrink-0" />
                Último pagamento: {fmtDate(license.last_payment_at)}
              </p>
            )}

            {!direct && (
              <>
                <p className="text-sm">Aparelhos: {license?.deviceLimit ?? "Ilimitados"}</p>
                <p className="break-words text-sm">
                  Master responsável: {license?.masterContact ?? "Consulte sua área comercial"}
                </p>
                {license?.model === "commercial_reseller" ? (
                  <ClientPixRenewal />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Para renovar, fale diretamente com seu Master.
                  </p>
                )}
              </>
            )}
          </div>

          {canOpenPublicCheckout && publicPath && (
            <div className="space-y-2 border-t pt-4">
              <Button asChild size="lg" className="w-full font-extrabold">
                <a href={publicPath}>
                  <QrCode className="mr-2 h-4 w-4" aria-hidden="true" />
                  Pagar / Renovar com Pix
                  <ExternalLink className="ml-2 h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                </a>
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Abre sua página segura de renovação via Pix para pagar, trocar de plano ou consultar o histórico.
              </p>
            </div>
          )}

          {direct && !publicPath && !details?.lifetime && license?.status !== "blocked" && license?.status !== "cancelled" && (
            <DirectPixRenewal />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
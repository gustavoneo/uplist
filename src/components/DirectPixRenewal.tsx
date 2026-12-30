import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBrl, type PaidPlanId } from "@/lib/license-plans";
import {
  checkSubscriptionPix,
  createSubscriptionPix,
  getSubscriptionPixOptions,
  type SubscriptionPixCheckout,
} from "@/lib/subscription-pix.functions";
import { RenewalsNotice, useRenewalsEnabled } from "./RenewalsAvailability";

function SubscriptionPixDialog({
  initial,
  onClose,
  onPaid,
}: {
  initial: SubscriptionPixCheckout;
  onClose: () => void;
  onPaid: (payment: SubscriptionPixCheckout) => void;
}) {
  const check = useServerFn(checkSubscriptionPix);
  const [payment, setPayment] = useState(initial);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const lock = useRef(false);
  const announced = useRef(false);

  const remaining = Math.max(
    0,
    Math.ceil(((payment.expiresAt ? Date.parse(payment.expiresAt) : now) - now) / 1000),
  );

  const refresh = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      setPayment(await check({ data: { orderId: payment.orderId } }));
      setError("");
    } catch {
      setError("Não foi possível consultar agora. Tente novamente em instantes.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (payment.status !== "pending" || remaining === 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [payment.orderId, payment.status, remaining === 0]);

  useEffect(() => {
    if (payment.status === "paid" && !announced.current) {
      announced.current = true;
      onPaid(payment);
    }
  }, [payment, onPaid]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="pix-checkout sm:max-w-2xl">
        <DialogHeader className="text-left">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-primary">
            <ScanLine className="h-4 w-4" />
            Pix Instantâneo · UpLIST
          </div>
          <DialogTitle className="text-2xl">
            {payment.status === "paid" ? "Pagamento confirmado" : "Pagar assinatura via Pix"}
          </DialogTitle>
          <DialogDescription>
            {payment.planName} · 30 dias de acesso
          </DialogDescription>
        </DialogHeader>

        <div className="pix-order-summary">
          <div>
            <span className="text-sm text-muted-foreground">Plano selecionado</span>
            <strong className="mt-1 block text-2xl">{payment.planName}</strong>
          </div>
          <div className="sm:text-right">
            <span className="text-sm text-muted-foreground">Total a pagar</span>
            <strong className="mt-1 block text-2xl text-primary tabular-nums">
              {formatBrl(payment.amountCents)}
            </strong>
          </div>
        </div>

        {payment.status === "paid" ? (
          <div className="flex flex-col items-center gap-3 py-6 text-primary">
            <CheckCircle2 className="h-12 w-12" />
            <p className="text-center font-semibold">
              {payment.fulfillmentMessage ?? "Assinatura confirmada e liberada por +30 dias!"}
            </p>
          </div>
        ) : payment.status === "cancelled" || payment.status === "refunded" ? (
          <p role="status" className="text-sm text-muted-foreground">
            Esta cobrança Pix foi cancelada. Feche esta janela para gerar uma nova cobrança.
          </p>
        ) : (
          <div className="min-w-0 space-y-4">
            {remaining > 0 && payment.code ? (
              <div className="pix-payment-grid">
                <div className="flex flex-col items-center gap-3">
                  <div className="pix-qr">
                    <QRCodeSVG
                      value={payment.code}
                      size={196}
                      bgColor="var(--pix-paper)"
                      fgColor="var(--pix-ink)"
                      marginSize={2}
                      title="QR Code Pix"
                    />
                  </div>
                  <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Clock3 className="h-4 w-4" />
                    Válido por{" "}
                    <strong className="text-foreground tabular-nums">
                      {Math.floor(remaining / 60).toString().padStart(2, "0")}:
                      {(remaining % 60).toString().padStart(2, "0")}
                    </strong>
                  </span>
                </div>
                <div className="min-w-0 space-y-3">
                  <label htmlFor="direct-pix-full-code" className="block text-sm font-bold">
                    Pix Copia e Cola
                  </label>
                  <div
                    id="direct-pix-full-code"
                    role="textbox"
                    aria-label="Código Pix completo"
                    aria-readonly="true"
                    tabIndex={0}
                    className="pix-full-code"
                  >
                    {payment.code}
                  </div>
                  <Button
                    type="button"
                    className="w-full"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(payment.code ?? "");
                        setCopied(true);
                        toast.success("Código Pix copiado.");
                      } catch {
                        toast.error("Não foi possível copiar o código.");
                      }
                    }}
                  >
                    {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Código copiado" : "Copiar código Pix"}
                  </Button>
                </div>
              </div>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {remaining === 0
                  ? "QR Code expirado. Consulte o pagamento ou feche para gerar um novo Pix."
                  : "Aguardando código Pix. Clique em consultar pagamento."}
              </p>
            )}
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Liberação automática imediata assim que o Pix for confirmado.
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        )}

        <DialogFooter className="border-t pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {payment.status !== "paid" && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void refresh()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Já paguei, verificar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DirectPixRenewal({ onActivated }: { onActivated?: () => void }) {
  const renewalsCtx = useRenewalsEnabled();
  const readOptions = useServerFn(getSubscriptionPixOptions);
  const createPix = useServerFn(createSubscriptionPix);
  const checkPix = useServerFn(checkSubscriptionPix);
  const cache = useQueryClient();

  const q = useQuery({
    queryKey: ["direct-subscription-pix-options"],
    queryFn: () => readOptions(),
  });

  const [busy, setBusy] = useState<string | null>(null);
  const [pix, setPix] = useState<SubscriptionPixCheckout | null>(null);

  if (q.isPending) {
    return (
      <p className="border-t pt-4 text-sm text-muted-foreground">
        <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
        Carregando planos e pagamento Pix…
      </p>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div className="space-y-2 border-t pt-4">
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar os planos no momento.
        </p>
        <Button variant="outline" size="sm" onClick={() => q.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const data = q.data;
  const enabled = renewalsCtx && data.renewalsEnabled;

  if (!enabled) {
    return (
      <div className="space-y-3 border-t pt-4">
        <RenewalsNotice enabled={false} />
        {!data.clientRenewalsEnabled && data.globalRenewalsEnabled && (
          <p className="text-xs text-muted-foreground">
            As renovações automáticas estão desativadas para esta conta. Fale com o administrador.
          </p>
        )}
      </div>
    );
  }

  const startCheckout = async (planId: PaidPlanId) => {
    setBusy(planId);
    try {
      const checkout = await createPix({
        data: { planId, requestId: crypto.randomUUID() },
      });
      setPix(checkout);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o Pix.");
    } finally {
      setBusy(null);
    }
  };

  const resumePending = async () => {
    if (!data.pending) return;
    setBusy("resume");
    try {
      setPix(await checkPix({ data: { orderId: data.pending.orderId } }));
    } catch {
      toast.error("Não foi possível abrir a cobrança pendente.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold">Renovar ou trocar de plano via Pix</p>
          <p className="text-xs text-muted-foreground">
            Escolha um plano abaixo para gerar seu Pix instantâneo (+30 dias somados ao vencimento).
          </p>
        </div>
      </div>

      {!data.fastdepixConfigured && (
        <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
          O gateway Pix ainda está aguardando a configuração da chave do servidor pelo administrador.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = data.currentPlanId === plan.id;
          const isLoading = busy === plan.id;
          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition ${
                isCurrent ? "border-primary bg-primary/5" : "bg-card"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-base font-bold">{plan.fullName}</strong>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 rounded bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                      <Sparkles className="h-3 w-3" /> Atual
                    </span>
                  )}
                </div>
                <p className="text-2xl font-extrabold text-primary tabular-nums">
                  {formatBrl(plan.priceCents)}
                  <span className="text-xs font-medium text-muted-foreground"> / 30 dias</span>
                </p>
                <p className="text-xs text-muted-foreground">{plan.summary}</p>
              </div>
              <Button
                type="button"
                size="sm"
                className="w-full"
                variant={isCurrent ? "default" : "outline"}
                disabled={Boolean(busy) || !data.fastdepixConfigured}
                onClick={() => void startCheckout(plan.id)}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                {isCurrent ? "Renovar agora (Pix)" : "Escolher plano (Pix)"}
              </Button>
            </div>
          );
        })}
      </div>

      {data.pending && (
        <Button
          type="button"
          variant="link"
          className="h-auto justify-start whitespace-normal p-0 text-sm"
          disabled={Boolean(busy)}
          onClick={() => void resumePending()}
        >
          Abrir cobrança Pix pendente ({data.pending.planName} · {formatBrl(data.pending.amountCents)})
        </Button>
      )}

      {pix && (
        <SubscriptionPixDialog
          initial={pix}
          onClose={() => {
            setPix(null);
            void cache.invalidateQueries({ queryKey: ["direct-subscription-pix-options"] });
          }}
          onPaid={(payment) => {
            toast.success(payment.fulfillmentMessage ?? "Pagamento confirmado! Assinatura renovada.");
            void cache.invalidateQueries({ queryKey: ["license"] });
            void cache.invalidateQueries({ queryKey: ["direct-subscription-pix-options"] });
            onActivated?.();
          }}
        />
      )}
    </div>
  );
}

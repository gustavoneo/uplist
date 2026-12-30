import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { AppearanceToggle } from "@/components/AppearanceToggle";
import { Button } from "@/components/ui/button";
import { formatBrl } from "@/lib/license-plans";
import { formatBrtDate, formatBrtDateTime } from "@/lib/public-billing";
import {
  createPublicBillingPix,
  getPublicBillingPage,
  pollPublicBillingPixStatus,
  verifyPublicBillingPixNow,
  type PublicPixCheckout,
} from "@/lib/public-billing.functions";

export const Route = createFileRoute("/assinatura/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Assinatura e Renovação Pix — UpList" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "description", content: "Página segura de renovação via Pix da sua assinatura UpList." },
    ],
  }),
  component: PublicSubscriptionBillingPage,
});

function isSafeImageSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  return trimmed.startsWith("data:image/") || trimmed.startsWith("https://");
}

function makeRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function paymentStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case "paid":
      return {
        label: "Pago",
        className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      };
    case "pending":
      return {
        label: "Pendente",
        className: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      };
    case "expired":
      return {
        label: "Expirado",
        className: "border-border bg-muted text-muted-foreground",
      };
    case "cancelled":
      return {
        label: "Cancelado",
        className: "border-destructive/30 bg-destructive/10 text-destructive",
      };
    case "refunded":
      return {
        label: "Estornado",
        className: "border-destructive/30 bg-destructive/10 text-destructive",
      };
    default:
      return {
        label: status,
        className: "border-border bg-muted text-muted-foreground",
      };
  }
}

function subscriptionToneClasses(tone: "normal" | "warning" | "danger") {
  if (tone === "danger") {
    return {
      badge: "border-destructive/30 bg-destructive/10 text-destructive",
      bar: "bg-destructive",
      text: "text-destructive",
    };
  }
  if (tone === "warning") {
    return {
      badge: "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
      bar: "bg-amber-500",
      text: "text-amber-700 dark:text-amber-300",
    };
  }
  return {
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    bar: "bg-primary",
    text: "text-foreground",
  };
}

function formatCountdown(expiresAt: string | null, nowMs: number): string | null {
  if (!expiresAt) return null;
  const diffSec = Math.floor((Date.parse(expiresAt) - nowMs) / 1000);
  if (!Number.isFinite(diffSec)) return null;
  if (diffSec <= 0) return "Expirado";
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function PublicSubscriptionBillingPage() {
  const { token } = Route.useParams();
  const queryClient = useQueryClient();

  const fetchPage = useServerFn(getPublicBillingPage);
  const createPix = useServerFn(createPublicBillingPix);
  const pollLocalStatus = useServerFn(pollPublicBillingPixStatus);
  const verifyPixNow = useServerFn(verifyPublicBillingPixNow);

  const pageQuery = useQuery({
    queryKey: ["public-billing", token],
    queryFn: () => fetchPage({ data: { token } }),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const data = pageQuery.data;
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [activePix, setActivePix] = useState<PublicPixCheckout | null>(null);
  const [generating, setGenerating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmedBanner, setConfirmedBanner] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const requestIdRef = useRef<string>(makeRequestId());
  const pixSectionRef = useRef<HTMLDivElement>(null);

  // Sync initial selected plan and pending Pix from loaded subscription
  useEffect(() => {
    if (!data || !data.found) return;
    setSelectedPlanId((prev) => {
      if (prev && data.planOptions.some((p) => p.id === prev)) return prev;
      const match = data.planOptions.find((p) => p.id === data.subscription.planId);
      return match?.id ?? data.planOptions[0]?.id ?? null;
    });
    if (data.activePix) {
      setActivePix((prev) => (prev?.orderId === data.activePix?.orderId ? prev : data.activePix));
    }
  }, [data]);

  // Countdown ticker while Pix is pending
  useEffect(() => {
    if (!activePix || activePix.status !== "pending") return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activePix]);

  const handlePaymentConfirmed = useCallback(async () => {
    setActivePix(null);
    setConfirmedBanner(true);
    setStatusFeedback(null);
    requestIdRef.current = makeRequestId();
    toast.success("Pagamento confirmado. Sua assinatura foi renovada.");
    await queryClient.invalidateQueries({ queryKey: ["public-billing", token] });
  }, [queryClient, token]);

  // 5-second background polling: reads ONLY local DB via pollPublicBillingPixStatus (never queries FastDePix)
  useEffect(() => {
    if (!activePix || activePix.status !== "pending") return;
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await pollLocalStatus({
          data: { token, orderId: activePix.orderId },
        });
        if (cancelled) return;
        if (res.paid) {
          await handlePaymentConfirmed();
        } else if (res.expired) {
          setActivePix((prev) => (prev ? { ...prev, status: res.status } : null));
          setStatusFeedback("Este Pix expirou ou foi cancelado. Gere um novo código Pix abaixo.");
        }
      } catch {
        // Ignore transient local polling errors; next 5s tick will retry.
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activePix, handlePaymentConfirmed, pollLocalStatus, token]);

  const selectedPlan = useMemo(() => {
    if (!data || !data.found) return null;
    return (
      data.planOptions.find((p) => p.id === selectedPlanId) ??
      data.planOptions.find((p) => p.id === data.subscription.planId) ??
      data.planOptions[0] ??
      null
    );
  }, [data, selectedPlanId]);

  const isSwitchingPlan = Boolean(
    data && data.found && selectedPlan && selectedPlan.id !== data.subscription.planId,
  );

  const handleSelectPlan = (planId: string) => {
    setSelectedPlanId(planId);
    requestIdRef.current = makeRequestId();
    setStatusFeedback(null);
    if (activePix && activePix.planId !== planId) {
      setActivePix(null);
    }
  };

  const handleGeneratePix = async (forceFresh = false) => {
    if (!data || !data.found || !data.renewalsEnabled) return;
    if (forceFresh) {
      requestIdRef.current = makeRequestId();
    }
    setGenerating(true);
    setConfirmedBanner(false);
    setStatusFeedback(null);
    setQrImgFailed(false);

    try {
      const result = await createPix({
        data: {
          token,
          selectedPlanId: selectedPlan?.id ?? null,
          requestId: requestIdRef.current,
        },
      });
      setActivePix(result);
      await queryClient.invalidateQueries({ queryKey: ["public-billing", token] });
      window.setTimeout(() => {
        pixSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível gerar o código Pix agora.";
      setStatusFeedback(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPix = async () => {
    if (!activePix?.code) return;
    try {
      await navigator.clipboard.writeText(activePix.code);
      setCopied(true);
      toast.success("Código Pix copiado!");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar automaticamente. Selecione e copie o código manualmente.");
    }
  };

  const handleVerifyNow = async () => {
    if (!activePix) return;
    setVerifying(true);
    setStatusFeedback(null);
    try {
      const res = await verifyPixNow({
        data: { token, orderId: activePix.orderId },
      });
      if (res.paid) {
        await handlePaymentConfirmed();
      } else if (res.expired) {
        setActivePix((prev) => (prev ? { ...prev, status: res.status } : null));
        setStatusFeedback(res.message);
      } else {
        setStatusFeedback(res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível verificar o pagamento.";
      setStatusFeedback(msg);
      toast.error(msg);
    } finally {
      setVerifying(false);
    }
  };

  if (pageQuery.isLoading) {
    return (
      <main className="min-h-screen bg-background px-4 py-16">
        <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-3 rounded-xl border bg-card p-10 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm font-semibold text-muted-foreground">Carregando dados da assinatura…</p>
        </div>
      </main>
    );
  }

  if (pageQuery.isError) {
    return (
      <main className="min-h-screen bg-background px-4 py-16">
        <div className="mx-auto max-w-md space-y-4 rounded-xl border bg-card p-8 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="text-xl font-extrabold">Não foi possível abrir esta cobrança</h1>
          <p className="text-sm text-muted-foreground">
            Houve uma falha temporária ao consultar sua assinatura. Tente novamente em instantes.
          </p>
          <Button type="button" onClick={() => pageQuery.refetch()} className="w-full">
            Tentar novamente
          </Button>
        </div>
      </main>
    );
  }

  if (!data || !data.found) {
    return (
      <main className="min-h-screen bg-background px-4 py-16">
        <div className="mx-auto max-w-md space-y-4 rounded-xl border bg-card p-8 text-center">
          <XCircle className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="text-xl font-extrabold">Link de assinatura não encontrado</h1>
          <p className="text-sm text-muted-foreground">
            Verifique se o endereço foi copiado por completo ou solicite um novo link de cobrança ao suporte.
          </p>
        </div>
      </main>
    );
  }

  const { subscription } = data;
  const toneStyles = subscriptionToneClasses(subscription.tone);
  const displayedAmountCents = selectedPlan?.priceCents ?? subscription.amountCents;
  const pixExpired =
    activePix !== null &&
    (activePix.status === "expired" ||
      activePix.status === "cancelled" ||
      activePix.status === "refunded" ||
      (activePix.status === "pending" && Boolean(activePix.expiresAt && Date.parse(activePix.expiresAt) <= nowMs)));
  const countdown = activePix && activePix.status === "pending" ? formatCountdown(activePix.expiresAt, nowMs) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Bar */}
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src={iconAsset.url}
              alt="UpList"
              className="h-9 w-9 rounded-lg object-contain"
            />
            <div>
              <p className="text-base font-extrabold leading-tight tracking-tight">UpList</p>
              <p className="text-xs font-medium text-muted-foreground">
                Licença de <span className="font-bold text-foreground">{data.customerName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Pagamento seguro
            </span>
            <AppearanceToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Confirmed Payment Success Banner */}
        {confirmedBanner && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-900 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-extrabold">Pagamento confirmado. Sua assinatura foi renovada.</p>
              <p className="mt-0.5 text-xs opacity-90">
                Novo vencimento atualizado para {formatBrtDate(subscription.expiresAt)}. Seu acesso já está liberado.
              </p>
            </div>
          </div>
        )}

        {/* Expiration / Suspension Alert Banner */}
        {!confirmedBanner && subscription.bannerTone && subscription.bannerText && (
          <div
            role="alert"
            className={
              subscription.bannerTone === "danger"
                ? "flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive"
                : "flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 p-4 text-amber-900 dark:text-amber-200"
            }
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-sm font-bold">{subscription.bannerText}</p>
          </div>
        )}

        {/* Main Subscription Summary Card */}
        <section className="rounded-xl border bg-card p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-6 border-b pb-6 md:flex-row md:items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border bg-muted px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  Ciclo {subscription.cycleLabel}
                </span>
                <span className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-extrabold ${toneStyles.badge}`}>
                  {subscription.statusLabel}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {subscription.planName}
              </h1>
              {isSwitchingPlan && selectedPlan && data.renewalsEnabled && (
                <p className="text-xs font-semibold text-primary">
                  Plano selecionado para renovação: {selectedPlan.name} ({selectedPlan.priceFormatted}/mês) — A troca vale a partir do pagamento.
                </p>
              )}
            </div>

            <div className="flex flex-col items-start gap-1 md:items-end">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Valor da renovação
              </span>
              <p className="text-3xl font-black tabular-nums tracking-tight sm:text-4xl">
                {formatBrl(displayedAmountCents)}
                <span className="ml-1 text-sm font-semibold text-muted-foreground">/mês</span>
              </p>
            </div>
          </div>

          {/* Expiration Progress + Metadata */}
          <div className="grid grid-cols-1 gap-6 py-6 md:grid-cols-3">
            <div className="space-y-2 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="inline-flex items-center gap-2 font-semibold text-muted-foreground">
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Vencimento:{" "}
                  <strong className="tabular-nums text-foreground">
                    {subscription.isLifetime ? "Vitalício" : formatBrtDate(subscription.expiresAt)}
                  </strong>
                </span>
                <span className={`text-sm font-extrabold tabular-nums ${toneStyles.text}`}>
                  {subscription.daysLabel}
                </span>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={subscription.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${toneStyles.bar}`}
                  style={{ width: `${subscription.progressPercent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Cliente desde</p>
                <p className="mt-1 text-sm font-bold tabular-nums">
                  {formatBrtDate(subscription.customerSince)}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Renovações</p>
                <p className="mt-1 text-sm font-bold tabular-nums">{subscription.renewalCount}</p>
              </div>
            </div>
          </div>

          {/* Primary CTA or Admin Disabled Notice */}
          {data.renewalsDisabledByAdmin ? (
            <div
              role="status"
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3.5 text-sm font-semibold text-amber-900 dark:text-amber-200"
            >
              A renovação online foi desativada pelo administrador. Entre em contato com o suporte para mais informações.
            </div>
          ) : subscription.visualStatus === "cancelada" ? (
            <div
              role="status"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3.5 text-sm font-semibold text-destructive"
            >
              Esta assinatura está cancelada e não aceita renovações online.
            </div>
          ) : subscription.isLifetime ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
              Sua assinatura possui acesso vitalício e não precisa de renovação.
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
              <p className="text-xs text-muted-foreground">
                Pagamento instantâneo via Pix com liberação automática assim que confirmado.
              </p>
              <Button
                type="button"
                size="lg"
                disabled={generating || !data.fastdepixConfigured}
                onClick={() => void handleGeneratePix(false)}
                className="w-full font-extrabold sm:w-auto"
              >
                {generating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Gerando Pix…
                  </>
                ) : (
                  <>
                    <QrCode className="mr-2 h-4 w-4" />
                    Renovar com Pix
                  </>
                )}
              </Button>
            </div>
          )}

          {!data.fastdepixConfigured && data.renewalsEnabled && (
            <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-300">
              O gateway Pix ainda está sendo configurado pelo administrador. Tente novamente em breve.
            </p>
          )}
        </section>

        {/* Active Pix Payment Box */}
        {activePix && data.renewalsEnabled && (
          <section
            ref={pixSectionRef}
            aria-label="Pagamento via Pix"
            className="rounded-xl border-2 border-primary/30 bg-card p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <div>
                <h2 className="text-lg font-extrabold">Finalize o pagamento via Pix</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {activePix.planName} —{" "}
                  <strong className="tabular-nums text-foreground">{formatBrl(activePix.amountCents)}</strong>
                  {activePix.isPlanSwitch ? " (troca aplicada após confirmação)" : ""}
                </p>
              </div>
              {activePix.expiresAt && (
                <div className="inline-flex items-center gap-1.5 rounded-md border bg-muted px-3 py-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Expira em {formatBrtDateTime(activePix.expiresAt)}
                    {countdown && countdown !== "Expirado" ? ` (${countdown})` : ""}
                  </span>
                </div>
              )}
            </div>

            {pixExpired ? (
              <div className="mt-5 space-y-4 rounded-lg border border-destructive/30 bg-destructive/10 p-5 text-center">
                <XCircle className="mx-auto h-8 w-8 text-destructive" />
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-destructive">
                    Este código Pix expirou ou foi cancelado.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Nenhum valor foi cobrado. Gere um novo código Pix para renovar sua assinatura.
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGeneratePix(true)}
                >
                  {generating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Gerando novo Pix…
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Gerar novo Pix
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-start">
                {/* QR Code */}
                <div className="flex flex-col items-center justify-center rounded-xl border bg-white p-4">
                  {isSafeImageSrc(activePix.qrImageUrl) && !qrImgFailed ? (
                    <img
                      src={activePix.qrImageUrl!}
                      alt="QR Code Pix para pagamento"
                      className="h-52 w-52 object-contain"
                      onError={() => setQrImgFailed(true)}
                    />
                  ) : activePix.code ? (
                    <QRCodeSVG value={activePix.code} size={208} level="M" includeMargin />
                  ) : (
                    <div className="grid h-52 w-52 place-items-center text-center text-xs text-neutral-500">
                      QR Code indisponível
                    </div>
                  )}
                </div>

                {/* Instructions + Copy-Paste + Manual Verification */}
                <div className="min-w-0 space-y-4">
                  <ol className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex items-start gap-2.5">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-primary/10 text-xs font-extrabold text-primary">
                        1
                      </span>
                      <span>Abra o app do seu banco e escolha pagar com Pix.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-primary/10 text-xs font-extrabold text-primary">
                        2
                      </span>
                      <span>Escaneie o QR Code ao lado ou copie e cole o código Pix abaixo.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-primary/10 text-xs font-extrabold text-primary">
                        3
                      </span>
                      <span>Após confirmar no banco, aguarde alguns segundos — a renovação é automática.</span>
                    </li>
                  </ol>

                  {activePix.code && (
                    <div className="space-y-2">
                      <label
                        htmlFor="pix-copy-paste-field"
                        className="block text-xs font-bold uppercase tracking-wide text-muted-foreground"
                      >
                        Pix Copia e Cola
                      </label>
                      <textarea
                        id="pix-copy-paste-field"
                        readOnly
                        rows={3}
                        value={activePix.code}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full resize-none rounded-lg border bg-muted/60 p-3 font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      type="button"
                      onClick={() => void handleCopyPix()}
                      disabled={!activePix.code}
                      className="flex-1 sm:flex-none"
                    >
                      {copied ? (
                        <>
                          <Check className="mr-2 h-4 w-4" />
                          Código copiado
                        </>
                      ) : (
                        <>
                          <Copy className="mr-2 h-4 w-4" />
                          Copiar código Pix
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={verifying}
                      onClick={() => void handleVerifyNow()}
                      className="flex-1 sm:flex-none"
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Verificando…
                        </>
                      ) : (
                        <>
                          <RefreshCw className="mr-2 h-4 w-4" />
                          Já paguei, verificar
                        </>
                      )}
                    </Button>
                  </div>

                  {statusFeedback && (
                    <p role="status" className="rounded-lg border bg-muted/60 px-3.5 py-2.5 text-xs font-semibold text-foreground">
                      {statusFeedback}
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Optional Plan Selection Grid */}
        {data.renewalsEnabled && data.planOptions.length > 0 && (
          <section className="space-y-4 rounded-xl border bg-card p-6 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">Escolha ou altere seu plano</h2>
                <p className="text-sm text-muted-foreground">
                  Opcional: mantenha seu plano atual ou escolha outro antes de gerar o Pix.
                </p>
              </div>
              {isSwitchingPlan && (
                <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                  A troca vale a partir do pagamento
                </span>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-4 ${
                data.planOptions.length === 4 ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"
              }`}
            >
              {data.planOptions.map((plan) => {
                const isSelected = selectedPlan?.id === plan.id;
                const isCurrent = subscription.planId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                        : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">{plan.name}</span>
                        {isCurrent && (
                          <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                            Atual
                          </span>
                        )}
                      </div>
                      <p className="text-2xl font-black tabular-nums">
                        {plan.priceFormatted}
                        <span className="ml-1 text-xs font-semibold text-muted-foreground">/mês</span>
                      </p>
                      <ul className="space-y-1.5 text-xs text-muted-foreground">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 border-t pt-3 text-xs font-bold">
                      {isSelected ? (
                        <span className="text-primary">Selecionado para este Pix</span>
                      ) : (
                        <span className="text-muted-foreground">Selecionar plano</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* History: 2 Columns Side-by-Side on Desktop */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Payments Column */}
          <div className="rounded-xl border bg-card p-6">
            <div className="mb-4 flex items-center gap-2 border-b pb-3">
              <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-base font-extrabold">Pagamentos</h2>
            </div>

            {data.payments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum pagamento registrado ainda.
              </p>
            ) : (
              <ul className="divide-y">
                {data.payments.map((payment) => {
                  const badge = paymentStatusLabel(payment.status);
                  return (
                    <li key={payment.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{payment.planName}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {formatBrtDateTime(payment.paidAt ?? payment.createdAt)} · {payment.method}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-extrabold tabular-nums">
                          {formatBrl(payment.amountCents)}
                        </span>
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Renewals Column */}
          <div className="rounded-xl border bg-card p-6">
            <div className="mb-4 flex items-center gap-2 border-b pb-3">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-base font-extrabold">Renovações</h2>
            </div>

            {data.renewals.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma renovação registrada ainda.
              </p>
            ) : (
              <ul className="divide-y">
                {data.renewals.map((renewal) => (
                  <li key={renewal.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{renewal.planName}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        Período: {formatBrtDate(renewal.periodStart)} → {formatBrtDate(renewal.periodEnd)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold text-muted-foreground">Pago em</p>
                      <p className="text-xs font-bold tabular-nums">{formatBrtDateTime(renewal.paidAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      <footer className="mt-8 border-t bg-card/60 py-6 text-center text-xs font-semibold text-muted-foreground">
        Pagamentos processados pela FASTDEPIX
      </footer>
    </div>
  );
}

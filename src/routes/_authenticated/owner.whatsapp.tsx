import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  BellRing,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { Stat } from "@/components/ResellerUI";
import { WhatsAppTemplateEditor } from "@/components/WhatsAppTemplateEditor";
import {
  clearWhatsAppHistory,
  deleteWhatsAppLog,
  getWhatsAppBillingDashboard,
  runWhatsAppBillingCycleNow,
  saveWhatsAppBillingSettings,
  sendQuickWhatsAppMessage,
} from "@/lib/whatsapp-billing.functions";
import {
  formatBrPhoneDisplay,
  parseReminderDaysInput,
  TEMPLATE_META,
  type WhatsAppBillingConfig,
  type WhatsAppLogRecord,
} from "@/lib/whatsapp-billing";

export const Route = createFileRoute("/_authenticated/owner/whatsapp")({
  head: () => ({
    meta: [
      { title: "Cobranças WhatsApp — Painel Owner UpLIST" },
      { name: "description", content: "Configure cobranças automáticas, lembretes e modelos de WhatsApp." },
      { property: "og:title", content: "Cobranças WhatsApp — Painel Owner UpLIST" },
      { property: "og:description", content: "Automação de cobranças e lembretes pelo WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: WhatsAppBillingPage,
});

const MODE_LABELS: Record<WhatsAppLogRecord["mode"], string> = {
  auto: "Automático",
  manual: "Manual",
  teste: "Teste",
  confirmacao: "Confirmação",
};

const STATUS_BADGE: Record<WhatsAppLogRecord["status"], { label: string; cls: string }> = {
  sent: { label: "Enviada", cls: "border-success/30 bg-success/10 text-success" },
  failed: { label: "Falhou", cls: "border-destructive/40 bg-destructive/10 text-destructive" },
  skipped: { label: "Ignorada", cls: "border-border bg-muted text-muted-foreground" },
  offline: { label: "Offline", cls: "border-warning/40 bg-warning/10 text-warning" },
  daily_check: { label: "Rotina", cls: "border-border bg-muted text-muted-foreground" },
};

async function resizeDefaultImage(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg)$/i.test(file.type)) {
    throw new Error("Envie apenas imagens PNG ou JPEG.");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      el.src = url;
    });
    const ratio = Math.min(1, 900 / Math.max(img.width, img.height, 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Falha ao redimensionar imagem.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return file.type.toLowerCase() === "image/png"
      ? canvas.toDataURL("image/png")
      : canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function WhatsAppBillingPage() {
  const { master } = useAdministrativeAccess();
  const readDashboard = useServerFn(getWhatsAppBillingDashboard);
  const saveSettings = useServerFn(saveWhatsAppBillingSettings);
  const sendQuick = useServerFn(sendQuickWhatsAppMessage);
  const runCycle = useServerFn(runWhatsAppBillingCycleNow);
  const deleteLog = useServerFn(deleteWhatsAppLog);
  const clearHistory = useServerFn(clearWhatsAppHistory);
  const cache = useQueryClient();

  const q = useQuery({
    queryKey: ["owner-whatsapp-billing"],
    queryFn: () => readDashboard(),
    enabled: master,
  });

  const [draft, setDraft] = useState<WhatsAppBillingConfig | null>(null);
  const [daysInput, setDaysInput] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickText, setQuickText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [deletingLog, setDeletingLog] = useState<WhatsAppLogRecord | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const defaultImgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.data?.config && !draft) {
      setDraft(q.data.config);
      setDaysInput(q.data.config.reminderDays.join(", "));
    }
  }, [q.data?.config, draft]);

  if (!master) return <p role="alert">Acesso exclusivo do Owner.</p>;
  if (q.isPending) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando Cobranças WhatsApp…
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="space-y-3 py-8">
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar o módulo de cobranças.</p>
        <Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  const data = q.data;
  const config = draft ?? data.config;

  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["owner-whatsapp-billing"] });
  };

  const handleSave = async () => {
    const parsedDays = parseReminderDaysInput(daysInput);
    if (parsedDays.length === 0) {
      toast.error("Informe ao menos um dia de lembrete (ex.: 3, 2, 1, 0, -1).");
      return;
    }
    setBusy("save");
    try {
      const next: WhatsAppBillingConfig = { ...config, reminderDays: parsedDays };
      const res = await saveSettings({ data: next });
      setDraft(res.config);
      setDaysInput(res.config.reminderDays.join(", "));
      await refresh();
      toast.success("Configurações e modelos salvos.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setBusy(null);
    }
  };

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPhone.trim() || !quickText.trim()) return;
    setBusy("quick");
    try {
      const res = await sendQuick({ data: { phone: quickPhone, text: quickText } });
      await refresh();
      if (res.ok) {
        toast.success("Mensagem enviada pelo WhatsApp.");
        setQuickText("");
      } else {
        toast.error(res.error ?? "Falha no envio da mensagem.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar.");
    } finally {
      setBusy(null);
    }
  };

  const handleRunCycle = async () => {
    setBusy("cycle");
    try {
      const res = await runCycle({ data: { force: true } });
      await refresh();
      if (res.reason === "auto_sent") {
        toast.success("Ciclo executado: 1 cobrança enviada.");
      } else if (res.reason === "nothing_pending") {
        toast.info("Ciclo executado: nenhuma cobrança pendente para hoje.");
      } else if (res.reason === "wa_offline") {
        toast.warning("WhatsApp desconectado. Nenhuma tentativa foi consumida.");
      } else if (res.reason === "billing_disabled") {
        toast.info("Cobranças automáticas estão pausadas.");
      } else {
        toast.info(`Ciclo finalizado (${res.reason}).`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao executar ciclo.");
    } finally {
      setBusy(null);
    }
  };

  const formatDaysList = (days: number[]) =>
    days.map((d) => (d > 0 ? `+${d}d` : d === 0 ? "no dia" : `${d}d`)).join(", ");

  return (
    <div className="dashboard-workspace master-refresh space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="owner-eyebrow">UpLIST / Automação</p>
          <h1 className="mt-2 text-2xl font-bold">Cobranças WhatsApp</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lembretes automáticos, modelos personalizáveis e histórico de envios via Evolution API ({data.connection.instance}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={q.isFetching || !!busy}
            onClick={() => q.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!!busy}
            onClick={() => void handleRunCycle()}
          >
            {busy === "cycle" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Executar ciclo agora
          </Button>
          <Button size="sm" disabled={!!busy} onClick={() => void handleSave()}>
            {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar alterações
          </Button>
        </div>
      </header>

      {/* 4 KPI cards */}
      <div className="dashboard-metrics owner-metrics grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          label="Status da conexão"
          value={data.connection.online ? "Online" : "Offline"}
          icon={data.connection.online ? Wifi : WifiOff}
        />
        <Stat label="Enviadas hoje (UTC-3)" value={data.kpis.sentToday} icon={Send} />
        <Stat label="Entrega (30 dias)" value={`${data.kpis.deliveryRate30d}%`} icon={Activity} />
        <Stat label="Automações ativas" value={`${data.kpis.activeAutomations}/4`} icon={Sparkles} />
      </div>

      {!data.connection.online && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="font-semibold">Instância {data.connection.instance} está offline ({data.connection.state})</p>
            <p className="text-xs text-muted-foreground">
              {data.connection.error ?? "Verifique a conexão da instância no seu gerenciador da Evolution API. Envios automáticos pausam sem queimar tentativas."}
            </p>
          </div>
        </div>
      )}

      {/* 3 cards informativos das automações */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <BellRing className="h-4 w-4 text-primary" />
            Lembrete de vencimento
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Dias configurados: <strong className="text-foreground">{formatDaysList(config.reminderDays)}</strong> · às{" "}
            <strong className="text-foreground">{String(config.sendHourBrt).padStart(2, "0")}h (Brasília)</strong>.
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <CheckCircle2 className="h-4 w-4 text-success" />
            Confirmação de pagamento
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {config.billingEnabled && config.templates.renewed.active
              ? "Ativa: envia confirmação no WhatsApp assim que o Pix é aprovado."
              : "Pausada: ative o modelo 'Renovada' e a chave geral para disparar automaticamente."}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Liberação automática
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Ativa/reativa o acesso do cliente por +30 dias imediatamente após a aprovação verificada na FastDePix.
          </p>
        </div>
      </div>

      {/* Envio rápido + Configurações Gerais */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Envio rápido */}
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <MessageSquare className="h-4 w-4 text-primary" />
              Envio rápido (avulso)
            </h2>
            <p className="text-xs text-muted-foreground">
              Envie uma mensagem manual agora para qualquer WhatsApp brasileiro (8 ou 9 dígitos com DDD).
            </p>
          </div>
          <form onSubmit={handleQuickSend} className="space-y-3">
            <label className="block space-y-1 text-xs font-medium">
              WhatsApp com DDD
              <Input
                placeholder="(13) 99777-2698 ou (62) 9958-9616"
                value={quickPhone}
                disabled={busy === "quick"}
                onChange={(e) => setQuickPhone(e.target.value)}
                required
              />
            </label>
            <label className="block space-y-1 text-xs font-medium">
              Mensagem
              <Textarea
                rows={4}
                maxLength={3000}
                placeholder="Digite a mensagem avulsa..."
                value={quickText}
                disabled={busy === "quick"}
                onChange={(e) => setQuickText(e.target.value)}
                required
              />
            </label>
            <Button type="submit" className="w-full" disabled={busy === "quick"}>
              {busy === "quick" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar agora
            </Button>
          </form>
        </section>

        {/* Configurações gerais de cobrança */}
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div>
              <h2 className="text-base font-bold">Configurações Gerais de Cobrança</h2>
              <p className="text-xs text-muted-foreground">
                Agendador: configure um cron a cada 3 minutos em <code className="break-all">POST /api/public/jobs/whatsapp-billing</code> (ele só dispara dentro da hora escolhida).
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <Switch
                checked={config.billingEnabled}
                disabled={!!busy}
                onCheckedChange={(billingEnabled) => setDraft({ ...config, billingEnabled })}
              />
              <span>{config.billingEnabled ? "Cobranças ligadas" : "Pausadas"}</span>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
              <div>
                <span className="font-semibold">Cobrança com botão (URL)</span>
                <p className="text-xs text-muted-foreground">
                  Desligado (padrão): modo <strong>link</strong> (foto + texto + link, mais estável). Ligado: tenta botão URL com fallback automático para link.
                </p>
              </div>
              <Switch
                checked={config.sendStyle === "botao"}
                disabled={!!busy}
                onCheckedChange={(checked) => setDraft({ ...config, sendStyle: checked ? "botao" : "link" })}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              Dias de lembrete (positivo = antes, 0 = dia, negativo = após)
              <Input
                value={daysInput}
                disabled={!!busy}
                placeholder="3, 2, 1, 0, -1"
                onChange={(e) => setDaysInput(e.target.value)}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              Horário de envio (Brasília, 0–23h)
              <Input
                type="number"
                min={0}
                max={23}
                disabled={!!busy}
                value={config.sendHourBrt}
                onChange={(e) => setDraft({ ...config, sendHourBrt: Math.max(0, Math.min(23, Number(e.target.value) || 0)) })}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              Dias de tolerância antes de suspender (grace_days)
              <Input
                type="number"
                min={0}
                max={30}
                disabled={!!busy}
                value={config.graceDays}
                onChange={(e) => setDraft({ ...config, graceDays: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium">
              Tentativas máximas por dia em caso de falha
              <Input
                type="number"
                min={1}
                max={10}
                disabled={!!busy}
                value={config.maxAttempts}
                onChange={(e) => setDraft({ ...config, maxAttempts: Math.max(1, Math.min(10, Number(e.target.value) || 3)) })}
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
              <div>
                <span className="font-semibold">Suspensão automática por vencimento</span>
                <p className="text-xs text-muted-foreground">
                  Bloqueia automaticamente contas vencidas há mais de {config.graceDays} dia(s) (sempre ignora a conta do dono e clientes com renovação desativada).
                </p>
              </div>
              <Switch
                checked={config.autoSuspend}
                disabled={!!busy}
                onCheckedChange={(autoSuspend) => setDraft({ ...config, autoSuspend })}
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 sm:col-span-2">
              <div className="flex items-center gap-3">
                {config.defaultImage ? (
                  <img src={config.defaultImage} alt="Imagem padrão" className="h-10 w-10 rounded object-cover" />
                ) : (
                  <span className="grid h-10 w-10 place-items-center rounded bg-muted text-muted-foreground">
                    <ImagePlus className="h-4 w-4" />
                  </span>
                )}
                <div>
                  <p className="text-xs font-semibold">Imagem padrão de cobrança (fallback opcional)</p>
                  <p className="text-[11px] text-muted-foreground">Usada quando o modelo não tiver imagem própria.</p>
                </div>
              </div>
              <div className="flex gap-1.5">
                <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => defaultImgRef.current?.click()}>
                  {config.defaultImage ? "Trocar" : "Enviar"}
                </Button>
                {config.defaultImage && (
                  <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={!!busy} onClick={() => setDraft({ ...config, defaultImage: null })}>
                    Remover
                  </Button>
                )}
              </div>
              <input
                ref={defaultImgRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const img = await resizeDefaultImage(file);
                    setDraft({ ...config, defaultImage: img });
                    toast.success("Imagem padrão carregada. Clique em Salvar alterações.");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Erro ao processar imagem.");
                  } finally {
                    if (defaultImgRef.current) defaultImgRef.current.value = "";
                  }
                }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Editor dos 4 modelos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Modelos de Mensagem</h2>
            <p className="text-xs text-muted-foreground">
              Personalize cada etapa da régua de cobrança e acompanhe a prévia ao vivo.
            </p>
          </div>
          <Button size="sm" disabled={!!busy} onClick={() => void handleSave()}>
            {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar modelos
          </Button>
        </div>
        <WhatsAppTemplateEditor
          config={config}
          sendStyle={config.sendStyle}
          disabled={!!busy}
          onChange={setDraft}
        />
      </section>

      {/* Histórico dos últimos 30 dias */}
      <section className="space-y-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <div>
            <h2 className="text-base font-bold">Histórico de Mensagens (últimos 30 dias)</h2>
            <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
              <span>Total: <strong className="text-foreground tabular-nums">{data.kpis.total30d}</strong></span>
              <span className="text-success">Entregues: <strong className="tabular-nums">{data.kpis.delivered30d}</strong></span>
              <span className="text-destructive">Falhas: <strong className="tabular-nums">{data.kpis.failed30d}</strong></span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={q.isFetching} onClick={() => q.refetch()}>
              <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-destructive"
              disabled={!!busy || data.logs.length === 0}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar histórico
            </Button>
          </div>
        </div>

        {data.logs.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma mensagem registrada nos últimos 30 dias.
          </p>
        ) : (
          <div className="divide-y">
            {data.logs.map((item) => {
              const badge = STATUS_BADGE[item.status];
              const tplMeta = item.template_key ? TEMPLATE_META[item.template_key] : null;
              return (
                <article key={item.id} className="flex items-start gap-3 py-3.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-base" aria-hidden>
                    {tplMeta ? tplMeta.emoji : item.status === "offline" ? "📡" : "💬"}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      <strong className="truncate">
                        {item.customer_name || formatBrPhoneDisplay(item.phone)}
                      </strong>
                      {item.customer_name && item.phone && (
                        <span className="text-xs text-muted-foreground">{formatBrPhoneDisplay(item.phone)}</span>
                      )}
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {MODE_LABELS[item.mode]}
                      </span>
                      {tplMeta && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          {tplMeta.shortLabel}
                        </span>
                      )}
                      <span className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {item.provider_used === "botao" ? "Com botão" : "Link"}
                        {item.has_image ? " · c/ imagem" : ""}
                      </span>
                    </div>
                    <p className="line-clamp-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                      {item.preview}
                    </p>
                    {item.error && (
                      <p className="flex items-center gap-1 text-xs text-destructive">
                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                        {item.error}
                      </p>
                    )}
                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                      <Clock className="h-3 w-3" />
                      {new Date(item.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label="Apagar mensagem do histórico"
                    disabled={!!busy}
                    onClick={() => setDeletingLog(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* AlertDialog: apagar item individual */}
      <AlertDialog open={!!deletingLog} onOpenChange={(o) => { if (!o) setDeletingLog(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar registro do histórico?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove apenas o registro visual do histórico de envios e não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                const target = deletingLog;
                setDeletingLog(null);
                if (!target) return;
                setBusy("delete");
                try {
                  await deleteLog({ data: { id: target.id } });
                  await refresh();
                  toast.success("Registro removido.");
                } catch {
                  toast.error("Não foi possível remover o registro.");
                } finally {
                  setBusy(null);
                }
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog: limpar todo o histórico */}
      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar todo o histórico de mensagens?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os registros de envios dos últimos 30 dias serão removidos. As configurações e os modelos continuam salvos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                setConfirmClear(false);
                setBusy("clear");
                try {
                  await clearHistory();
                  await refresh();
                  toast.success("Histórico limpo.");
                } catch {
                  toast.error("Não foi possível limpar o histórico.");
                } finally {
                  setBusy(null);
                }
              }}
            >
              Limpar tudo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

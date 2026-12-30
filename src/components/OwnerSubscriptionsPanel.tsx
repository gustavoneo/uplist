import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ADMIN_ASSIGNABLE_PLAN_IDS,
  formatBrl,
  PLANS,
  type PlanId,
} from "@/lib/license-plans";
import type { LocalSubscriptionStatus } from "@/lib/subscriptions.server";
import {
  extendClientSubscription,
  listLocalSubscriptions,
  setAppGlobalRenewals,
  updateClientSubscription,
} from "@/lib/subscriptions-admin.functions";
import { sendSubscriberWhatsAppTemplate } from "@/lib/whatsapp-billing.functions";
import { TEMPLATE_KEYS, TEMPLATE_META, type TemplateKey } from "@/lib/whatsapp-billing";
import { Stat } from "./ResellerUI";

type SubscriberRow = Awaited<ReturnType<typeof listLocalSubscriptions>>["rows"][number];

const STATUS_META: Record<LocalSubscriptionStatus, { label: string; cls: string }> = {
  active: { label: "Ativa", cls: "border-success/30 bg-success/10 text-success" },
  trial: { label: "Teste grátis", cls: "border-primary/30 bg-primary/10 text-primary" },
  expired: { label: "Vencida", cls: "border-warning/40 bg-warning/15 text-warning" },
  blocked: { label: "Bloqueada", cls: "border-destructive/40 bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelada", cls: "border-destructive/40 bg-destructive/10 text-destructive" },
  pending: { label: "Pendente", cls: "border-border bg-muted text-muted-foreground" },
};

function fmtDate(iso: string | null): string {
  if (!iso) return "Sem data";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
  }).format(new Date(ts));
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(0, 10);
}

function fromDateInputValue(dateStr: string): string | null {
  if (!dateStr.trim()) return null;
  const parsed = Date.parse(`${dateStr}T23:59:59.000Z`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function OwnerSubscriptionsPanel() {
  const read = useServerFn(listLocalSubscriptions);
  const saveSub = useServerFn(updateClientSubscription);
  const extendSub = useServerFn(extendClientSubscription);
  const saveGlobal = useServerFn(setAppGlobalRenewals);
  const sendWaTemplate = useServerFn(sendSubscriberWhatsAppTemplate);
  const cache = useQueryClient();

  const q = useQuery({
    queryKey: ["owner-local-subscriptions"],
    queryFn: () => read(),
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);

  // Dialog states
  const [globalConfirm, setGlobalConfirm] = useState<boolean | null>(null);
  const [waDialog, setWaDialog] = useState<{ row: SubscriberRow; templateKey: TemplateKey } | null>(null);
  const [editing, setEditing] = useState<{
    row: SubscriberRow;
    planId: PlanId;
    status: LocalSubscriptionStatus;
    expiresDate: string;
    amountReais: string;
    renewalsEnabled: boolean;
    notes: string;
  } | null>(null);
  const [extending, setExtending] = useState<{ row: SubscriberRow; days: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: "renew30"; row: SubscriberRow }
    | { kind: "block"; row: SubscriberRow }
    | { kind: "unblock"; row: SubscriberRow }
    | null
  >(null);

  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["owner-local-subscriptions"] }),
      cache.invalidateQueries({ queryKey: ["license"] }),
    ]);
  };

  const runMutation = async (fn: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      toast.success(successMessage);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a alteração.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rows = q.data?.rows ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (planFilter !== "all" && row.planId !== planFilter) return false;
      if (!term) return true;
      return (
        row.email.toLowerCase().includes(term)
        || (row.phone ?? "").toLowerCase().includes(term)
        || row.planName.toLowerCase().includes(term)
      );
    });
  }, [rows, search, statusFilter, planFilter]);

  const counts = useMemo(() => {
    let active = 0;
    let trial = 0;
    let attention = 0;
    for (const r of rows) {
      if (r.status === "active") active++;
      else if (r.status === "trial") trial++;
      else if (r.status === "expired" || r.status === "blocked") attention++;
    }
    return { total: rows.length, active, trial, attention };
  }, [rows]);

  if (q.isPending) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando assinaturas locais…
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div className="space-y-3 py-8">
        <p role="alert" className="text-sm text-destructive">Não foi possível carregar as assinaturas.</p>
        <Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  const globalEnabled = q.data.globalRenewalsEnabled;

  return (
    <div className="space-y-6 pt-2">
      <div className="dashboard-metrics owner-metrics grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Contas cadastradas" value={counts.total} icon={Users} />
        <Stat label="Assinaturas ativas" value={counts.active} icon={CheckCircle2} />
        <Stat label="Em teste grátis" value={counts.trial} icon={Sparkles} />
        <Stat label="Vencidas / bloqueadas" value={counts.attention} icon={ShieldAlert} />
      </div>

      {/* Chave geral de renovações */}
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <CreditCard className="h-4 w-4 text-primary" />
            <h2>Renovações gerais do aplicativo (Pix)</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {globalEnabled
              ? "Clientes podem gerar cobranças Pix e renovar/trocar de plano dentro do app."
              : "Renovações desativadas globalmente. Nenhum cliente consegue gerar novas cobranças Pix."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-xs font-semibold ${globalEnabled ? "text-success" : "text-destructive"}`}>
            {globalEnabled ? "Ativadas" : "Desativadas"}
          </span>
          <Switch
            aria-label="Chave geral de renovações do aplicativo"
            checked={globalEnabled}
            disabled={busy}
            onCheckedChange={(next) => setGlobalConfirm(next)}
          />
        </div>
      </section>

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por e-mail, telefone ou plano…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filtrar por status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="active">Ativas</SelectItem>
            <SelectItem value="trial">Teste grátis</SelectItem>
            <SelectItem value="expired">Vencidas</SelectItem>
            <SelectItem value="blocked">Bloqueadas</SelectItem>
            <SelectItem value="pending">Pendentes</SelectItem>
          </SelectContent>
        </Select>
        <Select value={planFilter} onValueChange={setPlanFilter}>
          <SelectTrigger className="w-full sm:w-48" aria-label="Filtrar por plano">
            <SelectValue placeholder="Plano" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os planos</SelectItem>
            <SelectItem value="start">UpLIST Start</SelectItem>
            <SelectItem value="pro">UpLIST Pro</SelectItem>
            <SelectItem value="master">UpLIST Master</SelectItem>
            <SelectItem value="colaborador">UpLIST Colaborador</SelectItem>
            <SelectItem value="trial">Teste grátis</SelectItem>
            <SelectItem value="legacy">Legado (Mensal)</SelectItem>
          </SelectContent>
        </Select>
        <Button
          size="icon"
          variant="outline"
          aria-label="Recarregar assinaturas"
          disabled={q.isFetching}
          onClick={() => q.refetch()}
        >
          <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Tabela de assinaturas */}
      <div className="resale-table-wrap">
        <table className="w-full text-left text-sm">
          <thead className="border-b">
            <tr>
              <th className="py-3 pr-4">Cliente</th>
              <th className="py-3 pr-4">Plano</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 pr-4">Vencimento</th>
              <th className="py-3 pr-4">Último pgto</th>
              <th className="py-3 pr-4">Renovação</th>
              <th className="py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const badge = STATUS_META[row.status];
              return (
                <tr key={row.userId} className="border-b">
                  <td data-label="Cliente" className="max-w-64 break-words py-3 pr-4">
                    <p className="font-medium">{row.email}</p>
                    {row.phone && <p className="text-xs text-muted-foreground">{row.phone}</p>}
                  </td>
                  <td data-label="Plano" className="py-3 pr-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">{row.planName}</span>
                      {row.planId === "colaborador" && (
                        <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {row.planId === "trial" ? "Grátis" : `${formatBrl(row.amountCents)}/mês`}
                    </p>
                  </td>
                  <td data-label="Status" className="py-3 pr-4">
                    <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </td>
                  <td data-label="Vencimento" className="py-3 pr-4 tabular-nums">
                    {fmtDate(row.expiresAt)}
                  </td>
                  <td data-label="Último pgto" className="py-3 pr-4 tabular-nums text-muted-foreground">
                    {row.lastPaymentAt ? fmtDate(row.lastPaymentAt) : "—"}
                  </td>
                  <td data-label="Renovação" className="py-3 pr-4">
                    <Switch
                      aria-label={`Renovação individual de ${row.email}`}
                      checked={row.renewalsEnabled}
                      disabled={busy}
                      onCheckedChange={(checked) =>
                        void runMutation(
                          () =>
                            saveSub({
                              data: {
                                userId: row.userId,
                                planId: row.planId,
                                status: row.status,
                                expiresAt: row.expiresAt,
                                amountCents: row.amountCents,
                                renewalsEnabled: checked,
                                notes: row.notes,
                              },
                            }),
                          checked
                            ? `Renovação ativada para ${row.email}.`
                            : `Renovação desativada para ${row.email}.`,
                        )
                      }
                    />
                  </td>
                  <td data-label="Ações" className="py-3">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || !row.phone}
                        title={row.phone ? "Enviar cobrança/lembrete pelo WhatsApp" : "Cliente sem WhatsApp cadastrado"}
                        onClick={() => setWaDialog({ row, templateKey: row.status === "expired" ? "expired" : "before" })}
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-success" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        title="Renovar +30 dias manualmente"
                        onClick={() => setConfirmAction({ kind: "renew30", row })}
                      >
                        +30d
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        title="Estender dias personalizados"
                        onClick={() => setExtending({ row, days: "15" })}
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        title="Editar plano, valor e vencimento"
                        onClick={() =>
                          setEditing({
                            row,
                            planId: row.planId,
                            status: row.status,
                            expiresDate: toDateInputValue(row.expiresAt),
                            amountReais: (row.amountCents / 100).toFixed(2),
                            renewalsEnabled: row.renewalsEnabled,
                            notes: row.notes ?? "",
                          })
                        }
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      {row.status === "blocked" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          title="Desbloquear acesso"
                          onClick={() => setConfirmAction({ kind: "unblock", row })}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-success" />
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || row.isOwner}
                          title="Bloquear acesso"
                          onClick={() => setConfirmAction({ kind: "block", row })}
                        >
                          <Ban className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Nenhum cliente encontrado com esses filtros.
        </p>
      )}

      {/* Confirmação da chave geral */}
      <AlertDialog open={globalConfirm !== null} onOpenChange={(o) => { if (!o) setGlobalConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {globalConfirm ? "Ativar renovações no aplicativo?" : "Desativar renovações no aplicativo?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {globalConfirm
                ? "Os clientes com renovação individual habilitada poderão gerar cobranças Pix e renovar diretamente pelo app."
                : "Nenhum cliente poderá gerar novas cobranças Pix até você reativar esta chave."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const next = globalConfirm;
                setGlobalConfirm(null);
                if (next !== null) {
                  void runMutation(
                    () => saveGlobal({ data: { enabled: next } }),
                    next ? "Renovações gerais ativadas." : "Renovações gerais desativadas.",
                  );
                }
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmações de +30d / bloquear / desbloquear */}
      <AlertDialog open={confirmAction !== null} onOpenChange={(o) => { if (!o) setConfirmAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.kind === "renew30" && "Confirmar renovação manual (+30 dias)?"}
              {confirmAction?.kind === "block" && "Bloquear acesso desta conta?"}
              {confirmAction?.kind === "unblock" && "Liberar acesso desta conta?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {confirmAction?.kind === "renew30" &&
                `Adicionar +30 dias e registrar pagamento manual para ${confirmAction.row.email}.`}
              {confirmAction?.kind === "block" &&
                `${confirmAction.row.email} terá o acesso bloqueado imediatamente até ser liberado novamente.`}
              {confirmAction?.kind === "unblock" &&
                `${confirmAction.row.email} voltará ao status ativo respeitando a data de vencimento cadastrada.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={confirmAction?.kind === "block" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
              onClick={() => {
                const act = confirmAction;
                setConfirmAction(null);
                if (!act) return;
                if (act.kind === "renew30") {
                  void runMutation(
                    () => extendSub({ data: { userId: act.row.userId, days: 30, markPaid: true } }),
                    `Renovação +30 dias aplicada para ${act.row.email}.`,
                  );
                } else if (act.kind === "block") {
                  void runMutation(
                    () =>
                      saveSub({
                        data: {
                          userId: act.row.userId,
                          planId: act.row.planId,
                          status: "blocked",
                          expiresAt: act.row.expiresAt,
                          amountCents: act.row.amountCents,
                          renewalsEnabled: act.row.renewalsEnabled,
                          notes: act.row.notes,
                        },
                      }),
                    `Acesso bloqueado para ${act.row.email}.`,
                  );
                } else {
                  const nextStatus: LocalSubscriptionStatus =
                    act.row.expiresAt && Date.parse(act.row.expiresAt) > Date.now()
                      ? (act.row.planId === "trial" ? "trial" : "active")
                      : "expired";
                  void runMutation(
                    () =>
                      saveSub({
                        data: {
                          userId: act.row.userId,
                          planId: act.row.planId,
                          status: nextStatus,
                          expiresAt: act.row.expiresAt,
                          amountCents: act.row.amountCents,
                          renewalsEnabled: act.row.renewalsEnabled,
                          notes: act.row.notes,
                        },
                      }),
                    `Acesso atualizado para ${act.row.email}.`,
                  );
                }
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog: Estender dias personalizados */}
      <Dialog open={extending !== null} onOpenChange={(o) => { if (!o) setExtending(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Estender dias de acesso</DialogTitle>
            <DialogDescription className="break-words">{extending?.row.email}</DialogDescription>
          </DialogHeader>
          {extending && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[7, 15, 30, 60, 90].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={extending.days === String(d) ? "default" : "outline"}
                    onClick={() => setExtending({ ...extending, days: String(d) })}
                  >
                    +{d} dias
                  </Button>
                ))}
              </div>
              <label className="block space-y-1.5 text-sm font-medium">
                Quantidade de dias
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  value={extending.days}
                  onChange={(e) => setExtending({ ...extending, days: e.target.value })}
                />
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtending(null)} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                if (!extending) return;
                const days = Number.parseInt(extending.days, 10);
                if (!Number.isFinite(days) || days < 1 || days > 3650) {
                  toast.error("Informe uma quantidade válida de dias (1 a 3650).");
                  return;
                }
                const ok = await runMutation(
                  () => extendSub({ data: { userId: extending.row.userId, days, markPaid: false } }),
                  `+${days} dias adicionados para ${extending.row.email}.`,
                );
                if (ok) setExtending(null);
              }}
            >
              Aplicar extensão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Editar plano, valor, status e vencimento */}
      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gerenciar assinatura</DialogTitle>
            <DialogDescription className="break-words">{editing?.row.email}</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Plano</label>
                <Select
                  value={editing.planId}
                  onValueChange={(value) => {
                    const nextPlanId = value as PlanId;
                    const plan = PLANS[nextPlanId];
                    setEditing({
                      ...editing,
                      planId: nextPlanId,
                      amountReais: (plan.priceCents / 100).toFixed(2),
                      status: nextPlanId === "trial" ? "trial" : editing.status === "trial" ? "active" : editing.status,
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ADMIN_ASSIGNABLE_PLAN_IDS.map((id) => {
                      const p = PLANS[id];
                      return (
                        <SelectItem key={id} value={id}>
                          {p.fullName} — {p.priceCents > 0 ? formatBrl(p.priceCents) : "Grátis"}
                          {p.adminOnly ? " (Exclusivo Admin)" : ""}
                        </SelectItem>
                      );
                    })}
                    {editing.row.planId === "legacy" && (
                      <SelectItem value="legacy">UpLIST Mensal (Legado)</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{PLANS[editing.planId].summary}</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Status</label>
                  <Select
                    value={editing.status}
                    onValueChange={(v) => setEditing({ ...editing, status: v as LocalSubscriptionStatus })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Ativa</SelectItem>
                      <SelectItem value="trial">Teste grátis</SelectItem>
                      <SelectItem value="expired">Vencida</SelectItem>
                      <SelectItem value="blocked">Bloqueada</SelectItem>
                      <SelectItem value="pending">Pendente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <label className="block space-y-1.5 text-sm font-medium">
                  Valor mensal (R$)
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editing.amountReais}
                    onChange={(e) => setEditing({ ...editing, amountReais: e.target.value })}
                  />
                </label>
              </div>

              <label className="block space-y-1.5 text-sm font-medium">
                Data de vencimento
                <Input
                  type="date"
                  value={editing.expiresDate}
                  onChange={(e) => setEditing({ ...editing, expiresDate: e.target.value })}
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <span>Permitir renovação Pix para este cliente</span>
                <Switch
                  checked={editing.renewalsEnabled}
                  onCheckedChange={(checked) => setEditing({ ...editing, renewalsEnabled: checked })}
                />
              </label>

              <label className="block space-y-1.5 text-sm font-medium">
                Observação interna (opcional)
                <Input
                  maxLength={500}
                  placeholder="Ex.: plano colaborador autorizado"
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                if (!editing) return;
                const parsedAmount = Math.round(Number(editing.amountReais.replace(",", ".")) * 100);
                if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
                  toast.error("Informe um valor válido.");
                  return;
                }
                const ok = await runMutation(
                  () =>
                    saveSub({
                      data: {
                        userId: editing.row.userId,
                        planId: editing.planId,
                        status: editing.status,
                        expiresAt: fromDateInputValue(editing.expiresDate),
                        amountCents: parsedAmount,
                        renewalsEnabled: editing.renewalsEnabled,
                        notes: editing.notes.trim() || null,
                      },
                    }),
                  `Assinatura de ${editing.row.email} atualizada.`,
                );
                if (ok) setEditing(null);
              }}
            >
              Salvar alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Envio manual de modelo WhatsApp */}
      <Dialog open={waDialog !== null} onOpenChange={(o) => { if (!o) setWaDialog(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar cobrança / lembrete via WhatsApp</DialogTitle>
            <DialogDescription className="break-words">
              {waDialog?.row.email} · {waDialog?.row.phone ?? "Sem telefone"}
            </DialogDescription>
          </DialogHeader>
          {waDialog && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Escolha qual modelo enviar agora (será registrado no histórico como envio manual):
              </p>
              <div className="grid gap-2">
                {TEMPLATE_KEYS.map((key) => {
                  const meta = TEMPLATE_META[key];
                  const selected = waDialog.templateKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setWaDialog({ ...waDialog, templateKey: key })}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition ${
                        selected ? "border-primary bg-primary/10" : "hover:bg-muted/50"
                      }`}
                    >
                      <span className="text-lg leading-none" aria-hidden>{meta.emoji}</span>
                      <div>
                        <p className="text-sm font-semibold">{meta.label}</p>
                        <p className="text-xs text-muted-foreground">{meta.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setWaDialog(null)} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={busy || !waDialog}
              onClick={async () => {
                if (!waDialog) return;
                setBusy(true);
                try {
                  const res = await sendWaTemplate({
                    data: { userId: waDialog.row.userId, templateKey: waDialog.templateKey },
                  });
                  await cache.invalidateQueries({ queryKey: ["owner-whatsapp-billing"] });
                  if (res.ok) {
                    toast.success(`Mensagem '${TEMPLATE_META[waDialog.templateKey].shortLabel}' enviada!`);
                    setWaDialog(null);
                  } else {
                    toast.error(res.error ?? "Falha ao enviar mensagem pelo WhatsApp.");
                  }
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Não foi possível enviar.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar agora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

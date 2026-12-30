import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  Clock3,
  DollarSign,
  Eraser,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
import { formatBrl } from "@/lib/license-plans";
import {
  filterAdminTransactions,
  formatTransactionProviderLabel,
  summarizeAdminTransactions,
  TRANSACTION_PERIOD_OPTIONS,
  TRANSACTION_STATUS_FILTER_OPTIONS,
  TRANSACTION_STATUS_LABELS,
  type AdminTransactionItem,
  type AdminTransactionPeriod,
  type AdminTransactionStatus,
  type AdminTransactionStatusFilter,
} from "@/lib/transactions";
import {
  clearAdminTransactions,
  deleteAdminTransactions,
  listAdminTransactions,
} from "@/lib/transactions-admin.functions";
import { Stat } from "./ResellerUI";

const STATUS_BADGE_CLASS: Record<AdminTransactionStatus, string> = {
  paid: "border-success/30 bg-success/10 text-success",
  pending: "border-warning/40 bg-warning/15 text-warning",
  expired: "border-muted-foreground/30 bg-muted text-muted-foreground",
  cancelled: "border-destructive/40 bg-destructive/10 text-destructive",
  refunded: "border-destructive/40 bg-destructive/10 text-destructive",
};

function fmtDateTimeBrt(iso: string | null): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(ts));
}

function fmtDateShortBrt(iso: string | null): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
  }).format(new Date(ts));
}

function itemKey(item: Pick<AdminTransactionItem, "source" | "id">): string {
  return `${item.source}:${item.id}`;
}

type ConfirmAction =
  | { kind: "single"; item: AdminTransactionItem }
  | { kind: "selected"; items: AdminTransactionItem[] }
  | { kind: "pending_expired"; count: number }
  | { kind: "filtered"; count: number };

export function OwnerTransactionsPanel() {
  const listFn = useServerFn(listAdminTransactions);
  const deleteFn = useServerFn(deleteAdminTransactions);
  const clearFn = useServerFn(clearAdminTransactions);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AdminTransactionStatusFilter>("all");
  const [period, setPeriod] = useState<AdminTransactionPeriod>("30d");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const query = useQuery({
    queryKey: ["owner-transactions"],
    queryFn: () => listFn(),
  });

  const allItems = useMemo(() => query.data?.items ?? [], [query.data?.items]);

  const filteredItems = useMemo(
    () =>
      filterAdminTransactions(allItems, {
        search,
        status: statusFilter,
        period,
      }),
    [allItems, search, statusFilter, period],
  );

  const summary = useMemo(() => summarizeAdminTransactions(filteredItems), [filteredItems]);

  const pendingExpiredGlobalCount = useMemo(
    () => allItems.filter((i) => i.status === "pending" || i.status === "expired").length,
    [allItems],
  );

  const selectedItems = useMemo(
    () => filteredItems.filter((i) => selectedKeys.has(itemKey(i))),
    [filteredItems, selectedKeys],
  );

  const allVisibleSelected =
    filteredItems.length > 0 && selectedItems.length === filteredItems.length;

  const refreshData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["owner-transactions"] });
  };

  const deleteMutation = useMutation({
    mutationFn: (items: AdminTransactionItem[]) =>
      deleteFn({ data: { items: items.map((i) => ({ source: i.source, id: i.id })) } }),
    onSuccess: async (res) => {
      setSelectedKeys(new Set());
      setConfirmAction(null);
      await refreshData();
      toast.success(
        res.deletedCount === 1
          ? "1 transação removida do histórico."
          : `${res.deletedCount} transações removidas do histórico.`,
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Não foi possível apagar as transações.");
    },
  });

  const clearMutation = useMutation({
    mutationFn: (mode: "pending_expired" | "filtered") =>
      clearFn({
        data:
          mode === "pending_expired"
            ? { mode }
            : { mode, search, status: statusFilter, period },
      }),
    onSuccess: async (res) => {
      setSelectedKeys(new Set());
      setConfirmAction(null);
      await refreshData();
      if (res.deletedCount === 0) {
        toast.info("Nenhuma transação correspondia aos filtros para remover.");
      } else {
        toast.success(
          res.deletedCount === 1
            ? "1 transação removida do histórico."
            : `${res.deletedCount} transações removidas do histórico.`,
        );
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Não foi possível limpar o histórico.");
    },
  });

  const isBusy = deleteMutation.isPending || clearMutation.isPending;

  const toggleAllVisible = (checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) {
        if (checked) next.add(itemKey(item));
        else next.delete(itemKey(item));
      }
      return next;
    });
  };

  const toggleRow = (item: AdminTransactionItem, checked: boolean) => {
    const key = itemKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const handleConfirm = () => {
    if (!confirmAction || isBusy) return;
    if (confirmAction.kind === "single") {
      deleteMutation.mutate([confirmAction.item]);
    } else if (confirmAction.kind === "selected") {
      deleteMutation.mutate(confirmAction.items);
    } else if (confirmAction.kind === "pending_expired") {
      clearMutation.mutate("pending_expired");
    } else if (confirmAction.kind === "filtered") {
      clearMutation.mutate("filtered");
    }
  };

  const confirmTitle = !confirmAction
    ? ""
    : confirmAction.kind === "single"
      ? "Apagar esta transação do histórico?"
      : confirmAction.kind === "selected"
        ? `Apagar ${confirmAction.items.length} transação(ões) selecionada(s)?`
        : confirmAction.kind === "pending_expired"
          ? `Limpar ${confirmAction.count} pendente(s) e expirada(s)?`
          : `Limpar ${confirmAction.count} transação(ões) filtrada(s)?`;

  return (
    <div className="space-y-6">
      <div className="dashboard-metrics owner-metrics grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat
          label="Total aprovado no período"
          value={formatBrl(summary.approvedTotalCents)}
          icon={DollarSign}
        />
        <Stat
          label="Pagamentos aprovados"
          value={summary.approvedCount}
          icon={CheckCircle2}
        />
        <Stat
          label="Pendentes / expirados"
          value={summary.pendingOrExpiredCount}
          icon={Clock3}
        />
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar cliente, e-mail, WhatsApp ou ID…"
                className="pl-9"
                aria-label="Buscar transações"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as AdminTransactionStatusFilter)}
            >
              <SelectTrigger aria-label="Filtrar por status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {TRANSACTION_STATUS_FILTER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={period}
              onValueChange={(v) => setPeriod(v as AdminTransactionPeriod)}
            >
              <SelectTrigger aria-label="Filtrar por período">
                <SelectValue placeholder="Período" />
              </SelectTrigger>
              <SelectContent>
                {TRANSACTION_PERIOD_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Atualizar transações"
            title="Atualizar lista"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            {filteredItems.length} registro(s) exibido(s) · {allItems.length} no total
            {selectedItems.length > 0 ? ` · ${selectedItems.length} selecionado(s)` : ""}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {selectedItems.length > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isBusy}
                onClick={() => setConfirmAction({ kind: "selected", items: selectedItems })}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Apagar selecionadas ({selectedItems.length})
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy || pendingExpiredGlobalCount === 0}
              onClick={() =>
                setConfirmAction({ kind: "pending_expired", count: pendingExpiredGlobalCount })
              }
            >
              <Eraser className="mr-2 h-4 w-4" />
              Limpar pendentes e expiradas ({pendingExpiredGlobalCount})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={isBusy || filteredItems.length === 0}
              onClick={() => setConfirmAction({ kind: "filtered", count: filteredItems.length })}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Limpar filtradas ({filteredItems.length})
            </Button>
          </div>
        </div>
      </section>

      {query.isPending ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando histórico de transações…
        </div>
      ) : query.isError ? (
        <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm">
          <p role="alert">Não foi possível carregar o histórico de transações.</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          Nenhuma transação encontrada para os filtros selecionados.
        </div>
      ) : (
        <div className="resale-table-wrap rounded-xl border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40">
              <tr>
                <th className="w-10 px-3 py-3">
                  <Checkbox
                    aria-label="Selecionar todas as transações visíveis"
                    checked={allVisibleSelected}
                    onCheckedChange={(val) => toggleAllVisible(Boolean(val))}
                  />
                </th>
                <th className="px-3 py-3">Data / hora</th>
                <th className="px-3 py-3">Cliente</th>
                <th className="px-3 py-3">Plano</th>
                <th className="px-3 py-3">Valor</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Provedor / ID</th>
                <th className="px-3 py-3">Período referente</th>
                <th className="px-3 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const key = itemKey(item);
                const checked = selectedKeys.has(key);
                const txRef = item.providerTxId ?? item.id;
                const periodLabel =
                  item.periodStart && item.periodEnd
                    ? `${fmtDateShortBrt(item.periodStart)} → ${fmtDateShortBrt(item.periodEnd)}`
                    : "—";

                return (
                  <tr key={key} className="border-b last:border-b-0 hover:bg-muted/30">
                    <td className="px-3 py-3">
                      <Checkbox
                        aria-label={`Selecionar transação de ${item.customerName}`}
                        checked={checked}
                        onCheckedChange={(val) => toggleRow(item, Boolean(val))}
                      />
                    </td>
                    <td data-label="Data / hora" className="whitespace-nowrap px-3 py-3 text-xs tabular-nums">
                      <div>{fmtDateTimeBrt(item.paidAt ?? item.createdAt)}</div>
                      {item.paidAt && item.paidAt !== item.createdAt && (
                        <div className="text-muted-foreground">Criada: {fmtDateTimeBrt(item.createdAt)}</div>
                      )}
                    </td>
                    <td data-label="Cliente" className="min-w-44 px-3 py-3">
                      <div className="font-semibold">{item.customerName}</div>
                      <div className="break-all text-xs text-muted-foreground">{item.email}</div>
                      {item.phone && (
                        <div className="text-xs text-muted-foreground">{item.phone}</div>
                      )}
                    </td>
                    <td data-label="Plano" className="whitespace-nowrap px-3 py-3">
                      {item.planName}
                    </td>
                    <td data-label="Valor" className="whitespace-nowrap px-3 py-3 font-semibold tabular-nums">
                      {formatBrl(item.amountCents)}
                    </td>
                    <td data-label="Status" className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[item.status]}`}
                      >
                        {TRANSACTION_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td data-label="Provedor / ID" className="max-w-52 px-3 py-3 text-xs">
                      <div className="font-medium">{formatTransactionProviderLabel(item.provider)}</div>
                      <div className="truncate font-mono text-muted-foreground" title={txRef}>
                        {txRef}
                      </div>
                    </td>
                    <td data-label="Período referente" className="whitespace-nowrap px-3 py-3 text-xs tabular-nums text-muted-foreground">
                      {periodLabel}
                    </td>
                    <td data-label="Ações" className="px-3 py-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Apagar transação de ${item.customerName}`}
                        title="Apagar do histórico"
                        disabled={isBusy}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setConfirmAction({ kind: "single", item })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && !isBusy) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              {confirmAction?.kind === "single" && (
                <span className="block">
                  Registro de <strong>{confirmAction.item.customerName}</strong> ({confirmAction.item.planName},{" "}
                  {formatBrl(confirmAction.item.amountCents)} — {TRANSACTION_STATUS_LABELS[confirmAction.item.status]}).
                </span>
              )}
              <span className="block font-medium text-foreground">
                Atenção: apagar uma transação remove apenas o registro do histórico. Isso{" "}
                <strong>não cancela</strong> nem altera automaticamente o vencimento da assinatura do cliente.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBusy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={isBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                handleConfirm();
              }}
            >
              {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar exclusão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

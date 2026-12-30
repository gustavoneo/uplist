import { z } from "zod";

export type AdminTransactionSource = "payment" | "renewal";
export type AdminTransactionStatus = "pending" | "paid" | "expired" | "cancelled" | "refunded";
export type AdminTransactionStatusFilter = "all" | "pending" | "paid" | "expired" | "cancelled_failed";
export type AdminTransactionPeriod = "today" | "7d" | "30d" | "all";

export interface AdminTransactionItem {
  id: string;
  source: AdminTransactionSource;
  userId: string;
  customerName: string;
  email: string;
  phone: string | null;
  planId: string;
  planName: string;
  amountCents: number;
  status: AdminTransactionStatus;
  provider: string;
  providerTxId: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface AdminTransactionFilter {
  search?: string;
  status?: AdminTransactionStatusFilter;
  period?: AdminTransactionPeriod;
}

export interface AdminTransactionSummary {
  totalCount: number;
  approvedTotalCents: number;
  approvedCount: number;
  pendingOrExpiredCount: number;
}

export const TRANSACTION_STATUS_LABELS: Record<AdminTransactionStatus, string> = {
  pending: "Pendente",
  paid: "Aprovado",
  expired: "Expirado",
  cancelled: "Cancelado / falhou",
  refunded: "Estornado",
};

export const TRANSACTION_PERIOD_OPTIONS: ReadonlyArray<{ value: AdminTransactionPeriod; label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "all", label: "Todos" },
];

export const TRANSACTION_STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: AdminTransactionStatusFilter; label: string }> = [
  { value: "all", label: "Todos os status" },
  { value: "paid", label: "Aprovado" },
  { value: "pending", label: "Pendente" },
  { value: "expired", label: "Expirado" },
  { value: "cancelled_failed", label: "Cancelado / falhou" },
];

export function formatTransactionProviderLabel(provider: string): string {
  const normalized = provider.trim().toLowerCase();
  if (normalized === "fastdepix") return "FastDePix (Pix)";
  if (normalized === "manual") return "Renovação manual";
  if (normalized === "mercadopago") return "Mercado Pago (Pix)";
  if (!normalized) return "Sistema";
  return provider;
}

/** Returns UTC epoch ms for 00:00:00 of the current day in America/Sao_Paulo (UTC-3). */
export function getBrtDayStartMs(now: Date = new Date()): number {
  const brtOffsetMs = 3 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() - brtOffsetMs);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted.getTime() + brtOffsetMs;
}

function getEffectiveTimestampMs(item: AdminTransactionItem): number {
  const raw = item.paidAt ?? item.createdAt;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function filterAdminTransactions(
  items: readonly AdminTransactionItem[],
  filter: AdminTransactionFilter,
  now: Date = new Date(),
): AdminTransactionItem[] {
  const search = (filter.search ?? "").trim().toLowerCase();
  const statusFilter = filter.status ?? "all";
  const period = filter.period ?? "all";

  let minMs = 0;
  if (period === "today") {
    minMs = getBrtDayStartMs(now);
  } else if (period === "7d") {
    minMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  } else if (period === "30d") {
    minMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  }

  return items.filter((item) => {
    if (statusFilter === "paid" && item.status !== "paid") return false;
    if (statusFilter === "pending" && item.status !== "pending") return false;
    if (statusFilter === "expired" && item.status !== "expired") return false;
    if (statusFilter === "cancelled_failed" && item.status !== "cancelled" && item.status !== "refunded") {
      return false;
    }

    if (minMs > 0) {
      const ts = getEffectiveTimestampMs(item);
      if (ts < minMs) return false;
    }

    if (search) {
      const haystack = [
        item.customerName,
        item.email,
        item.phone ?? "",
        item.planName,
        item.id,
        item.providerTxId ?? "",
        item.provider,
        formatTransactionProviderLabel(item.provider),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}

export function summarizeAdminTransactions(items: readonly AdminTransactionItem[]): AdminTransactionSummary {
  let approvedTotalCents = 0;
  let approvedCount = 0;
  let pendingOrExpiredCount = 0;

  for (const item of items) {
    if (item.status === "paid") {
      approvedCount += 1;
      approvedTotalCents += Math.max(0, item.amountCents);
    } else if (item.status === "pending" || item.status === "expired") {
      pendingOrExpiredCount += 1;
    }
  }

  return {
    totalCount: items.length,
    approvedTotalCents,
    approvedCount,
    pendingOrExpiredCount,
  };
}

export const deleteTransactionsInputSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            source: z.enum(["payment", "renewal"]),
            id: z.string().trim().min(1).max(128),
          })
          .strict(),
      )
      .min(1, "Selecione ao menos uma transação.")
      .max(500, "Limite máximo de 500 registros por vez."),
  })
  .strict();

export const clearTransactionsInputSchema = z
  .object({
    mode: z.enum(["pending_expired", "filtered"]),
    search: z.string().max(160).optional(),
    status: z.enum(["all", "pending", "paid", "expired", "cancelled_failed"]).optional(),
    period: z.enum(["today", "7d", "30d", "all"]).optional(),
  })
  .strict();

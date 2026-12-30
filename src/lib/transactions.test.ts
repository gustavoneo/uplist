import { describe, expect, it } from "vitest";
import {
  clearTransactionsInputSchema,
  deleteTransactionsInputSchema,
  filterAdminTransactions,
  summarizeAdminTransactions,
  type AdminTransactionItem,
} from "./transactions";

const BASE_NOW = new Date("2026-12-30T15:00:00.000Z"); // 12:00 BRT

const SAMPLE_ITEMS: AdminTransactionItem[] = [
  {
    id: "tx-1",
    source: "payment",
    userId: "u-1",
    customerName: "João Silva",
    email: "joao@example.com",
    phone: "11999990001",
    planId: "start",
    planName: "UpLIST Start",
    amountCents: 2990,
    status: "paid",
    provider: "fastdepix",
    providerTxId: "fdp_1001",
    periodStart: "2026-12-30T12:00:00.000Z",
    periodEnd: "2027-01-29T12:00:00.000Z",
    createdAt: "2026-12-30T12:00:00.000Z",
    paidAt: "2026-12-30T12:01:00.000Z",
  },
  {
    id: "tx-2",
    source: "payment",
    userId: "u-2",
    customerName: "Maria Souza",
    email: "maria@example.com",
    phone: "11999990002",
    planId: "pro",
    planName: "UpLIST Pro",
    amountCents: 5990,
    status: "pending",
    provider: "fastdepix",
    providerTxId: "fdp_1002",
    periodStart: null,
    periodEnd: null,
    createdAt: "2026-12-27T14:00:00.000Z",
    paidAt: null,
  },
  {
    id: "tx-3",
    source: "payment",
    userId: "u-3",
    customerName: "Carlos Lima",
    email: "carlos@example.com",
    phone: null,
    planId: "master",
    planName: "UpLIST Master",
    amountCents: 9990,
    status: "expired",
    provider: "fastdepix",
    providerTxId: "fdp_1003",
    periodStart: null,
    periodEnd: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    paidAt: null,
  },
  {
    id: "ren-1",
    source: "renewal",
    userId: "u-4",
    customerName: "Ana Paula",
    email: "ana@example.com",
    phone: "21988887777",
    planId: "start",
    planName: "UpLIST Start",
    amountCents: 2990,
    status: "paid",
    provider: "manual",
    providerTxId: null,
    periodStart: "2026-11-15T10:00:00.000Z",
    periodEnd: "2026-12-15T10:00:00.000Z",
    createdAt: "2026-11-15T10:00:00.000Z",
    paidAt: "2026-11-15T10:00:00.000Z",
  },
  {
    id: "tx-4",
    source: "payment",
    userId: "u-5",
    customerName: "Pedro Alves",
    email: "pedro@example.com",
    phone: null,
    planId: "pro",
    planName: "UpLIST Pro",
    amountCents: 5990,
    status: "cancelled",
    provider: "fastdepix",
    providerTxId: "fdp_1004",
    periodStart: null,
    periodEnd: null,
    createdAt: "2026-12-28T10:00:00.000Z",
    paidAt: null,
  },
];

describe("transaction history filtering and summary", () => {
  it("filters by search term across customer, email, phone, and provider tx ID", () => {
    expect(filterAdminTransactions(SAMPLE_ITEMS, { search: "joão" }, BASE_NOW)).toHaveLength(1);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { search: "fdp_1003" }, BASE_NOW)).toHaveLength(1);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { search: "21988887777" }, BASE_NOW)).toHaveLength(1);
  });

  it("filters by status including combined cancelled/failed", () => {
    expect(filterAdminTransactions(SAMPLE_ITEMS, { status: "paid" }, BASE_NOW)).toHaveLength(2);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { status: "pending" }, BASE_NOW)).toHaveLength(1);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { status: "expired" }, BASE_NOW)).toHaveLength(1);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { status: "cancelled_failed" }, BASE_NOW)).toHaveLength(1);
  });

  it("filters by period using Brasília day start for today", () => {
    expect(filterAdminTransactions(SAMPLE_ITEMS, { period: "today" }, BASE_NOW).map((i) => i.id)).toEqual(["tx-1"]);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { period: "7d" }, BASE_NOW).map((i) => i.id)).toEqual(["tx-1", "tx-2", "tx-4"]);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { period: "30d" }, BASE_NOW).map((i) => i.id)).toEqual(["tx-1", "tx-2", "tx-3", "tx-4"]);
    expect(filterAdminTransactions(SAMPLE_ITEMS, { period: "all" }, BASE_NOW)).toHaveLength(5);
  });

  it("summarizes approved total, approved count, and pending/expired count", () => {
    const summary = summarizeAdminTransactions(SAMPLE_ITEMS);
    expect(summary).toEqual({
      totalCount: 5,
      approvedTotalCents: 5980,
      approvedCount: 2,
      pendingOrExpiredCount: 2,
    });
  });

  it("validates delete and clear input schemas", () => {
    expect(
      deleteTransactionsInputSchema.parse({
        items: [{ source: "payment", id: "tx-1" }],
      }).items,
    ).toHaveLength(1);
    expect(() => deleteTransactionsInputSchema.parse({ items: [] })).toThrow();
    expect(clearTransactionsInputSchema.parse({ mode: "pending_expired" }).mode).toBe("pending_expired");
  });
});

import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import {
  clearTransactionsInputSchema,
  deleteTransactionsInputSchema,
  filterAdminTransactions,
  type AdminTransactionItem,
  type AdminTransactionSource,
  type AdminTransactionStatus,
} from "./transactions";

type Ctx = { supabase: SupabaseClient; userId: string };

const FALLBACK_PAYMENTS_KEY = "uplist_local_payments_v1";
const FALLBACK_RENEWALS_KEY = "uplist_local_renewals_v1";

interface PaymentRow {
  id: string;
  user_id: string;
  provider: string;
  provider_tx_id: string | null;
  plan_id: string;
  plan_name: string;
  amount_cents: number;
  status: AdminTransactionStatus;
  expires_at: string | null;
  paid_at: string | null;
  period_start?: string | null;
  period_end?: string | null;
  created_at: string;
}

interface RenewalRow {
  id: string;
  user_id: string;
  payment_id: string | null;
  plan_id: string;
  plan_name: string;
  amount_cents: number;
  period_start: string;
  period_end: string;
  paid_at: string;
  created_at: string;
}

async function ownerOnly(ctx: Ctx) {
  const role = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  assertMaster(role.data, role.error);
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

function formatNameFallback(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "Cliente UpList";
  const withoutDomain = trimmed.includes("@") ? (trimmed.split("@")[0] ?? trimmed) : trimmed;
  const cleaned = withoutDomain.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Cliente UpList";
  return cleaned
    .split(" ")
    .slice(0, 4)
    .map((p) => (p.length > 0 ? p[0]!.toUpperCase() + p.slice(1) : p))
    .join(" ");
}

function effectivePaymentStatus(row: PaymentRow, nowMs: number): AdminTransactionStatus {
  if (row.status === "pending" && row.expires_at && Date.parse(row.expires_at) <= nowMs) {
    return "expired";
  }
  return row.status;
}

async function readFallbackArrays<T>(key: string): Promise<Array<{ userId: string; rows: T[] }>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const res = await supabaseAdmin
    .from("user_store")
    .select("user_id, value")
    .eq("key", key)
    .limit(1000);
  if (res.error || !Array.isArray(res.data)) return [];
  return res.data
    .filter((r) => Array.isArray(r.value))
    .map((r) => ({ userId: r.user_id, rows: r.value as unknown as T[] }));
}

async function collectAllTransactions(): Promise<AdminTransactionItem[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };

  const [payRes, renRes] = await Promise.all([
    db
      .from("app_subscription_payments")
      .select("id, user_id, provider, provider_tx_id, plan_id, plan_name, amount_cents, status, expires_at, paid_at, period_start, period_end, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    db
      .from("app_subscription_renewals")
      .select("id, user_id, payment_id, plan_id, plan_name, amount_cents, period_start, period_end, paid_at, created_at")
      .order("paid_at", { ascending: false })
      .limit(1000),
  ]);

  let payments: PaymentRow[] = [];
  if (!payRes.error && Array.isArray(payRes.data)) {
    payments = payRes.data as unknown as PaymentRow[];
  } else if (payRes.error && !isMissingTableError(payRes.error)) {
    // Fallback query without optional period_start/period_end columns on older schemas.
    const legacyPay = await db
      .from("app_subscription_payments")
      .select("id, user_id, provider, provider_tx_id, plan_id, plan_name, amount_cents, status, expires_at, paid_at, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (!legacyPay.error && Array.isArray(legacyPay.data)) {
      payments = legacyPay.data as unknown as PaymentRow[];
    }
  } else if (isMissingTableError(payRes.error)) {
    const fallbackLists = await readFallbackArrays<PaymentRow>(FALLBACK_PAYMENTS_KEY);
    payments = fallbackLists.flatMap((entry) => entry.rows);
  }

  let renewals: RenewalRow[] = [];
  if (!renRes.error && Array.isArray(renRes.data)) {
    renewals = renRes.data as unknown as RenewalRow[];
  } else if (isMissingTableError(renRes.error)) {
    const fallbackLists = await readFallbackArrays<RenewalRow>(FALLBACK_RENEWALS_KEY);
    renewals = fallbackLists.flatMap((entry) => entry.rows);
  }

  const userIds = Array.from(new Set([...payments.map((p) => p.user_id), ...renewals.map((r) => r.user_id)]));

  const profileMap = new Map<string, { email: string | null; phone: string | null }>();
  const nameMap = new Map<string, { name: string | null; email: string | null }>();

  if (userIds.length > 0) {
    const [profilesRes, authUsersRes] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, email, phone")
        .in("id", userIds.slice(0, 500)),
      supabaseAdmin.auth.admin
        .listUsers({ page: 1, perPage: 1000 })
        .catch(() => ({ data: { users: [] as Array<{ id: string; email?: string; user_metadata?: Record<string, unknown> }> } })),
    ]);

    for (const p of profilesRes.data ?? []) {
      profileMap.set(p.id, { email: p.email ?? null, phone: p.phone ?? null });
    }
    for (const u of authUsersRes.data.users ?? []) {
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      const rawName =
        (typeof meta["full_name"] === "string" && meta["full_name"].trim()) ||
        (typeof meta["name"] === "string" && meta["name"].trim()) ||
        null;
      nameMap.set(u.id, { name: rawName, email: u.email ?? null });
    }
  }

  const identityOf = (userId: string) => {
    const profile = profileMap.get(userId);
    const auth = nameMap.get(userId);
    const email = profile?.email || auth?.email || "Sem e-mail";
    const customerName = auth?.name || formatNameFallback(email !== "Sem e-mail" ? email : userId);
    return {
      customerName,
      email,
      phone: profile?.phone ?? null,
    };
  };

  const renewalByPaymentId = new Map<string, RenewalRow>();
  for (const r of renewals) {
    if (r.payment_id && !renewalByPaymentId.has(r.payment_id)) {
      renewalByPaymentId.set(r.payment_id, r);
    }
  }

  const paymentIds = new Set(payments.map((p) => p.id));
  const nowMs = Date.now();
  const items: AdminTransactionItem[] = [];

  for (const p of payments) {
    const identity = identityOf(p.user_id);
    const linkedRenewal = renewalByPaymentId.get(p.id);
    items.push({
      id: p.id,
      source: "payment",
      userId: p.user_id,
      customerName: identity.customerName,
      email: identity.email,
      phone: identity.phone,
      planId: p.plan_id,
      planName: p.plan_name,
      amountCents: p.amount_cents,
      status: effectivePaymentStatus(p, nowMs),
      provider: p.provider || "fastdepix",
      providerTxId: p.provider_tx_id ?? null,
      periodStart: p.period_start ?? linkedRenewal?.period_start ?? null,
      periodEnd: p.period_end ?? linkedRenewal?.period_end ?? null,
      createdAt: p.created_at,
      paidAt: p.paid_at ?? null,
    });
  }

  // Only include renewals that are NOT already represented by a payment row (e.g. manual Owner renewals).
  for (const r of renewals) {
    if (r.payment_id && paymentIds.has(r.payment_id)) continue;
    const identity = identityOf(r.user_id);
    items.push({
      id: r.id,
      source: "renewal",
      userId: r.user_id,
      customerName: identity.customerName,
      email: identity.email,
      phone: identity.phone,
      planId: r.plan_id,
      planName: r.plan_name,
      amountCents: r.amount_cents,
      status: "paid",
      provider: "manual",
      providerTxId: r.payment_id ?? null,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      createdAt: r.created_at || r.paid_at,
      paidAt: r.paid_at,
    });
  }

  items.sort((a, b) => Date.parse(b.paidAt ?? b.createdAt) - Date.parse(a.paidAt ?? a.createdAt));
  return items;
}

/**
 * Deletes ONLY history records from app_subscription_payments / app_subscription_renewals
 * (or user_store fallbacks). NEVER modifies app_subscriptions or customer validity dates.
 */
async function deleteHistoryRecords(
  targets: ReadonlyArray<{ source: AdminTransactionSource; id: string }>,
): Promise<number> {
  if (!targets.length) return 0;

  const paymentIds = Array.from(new Set(targets.filter((t) => t.source === "payment").map((t) => t.id)));
  const renewalIds = Array.from(new Set(targets.filter((t) => t.source === "renewal").map((t) => t.id)));

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };

  let deletedCount = 0;

  if (paymentIds.length > 0) {
    // Also remove renewal log entries linked exclusively to the deleted payment records so they don't reappear as orphan "manual" rows.
    const linkedRenewals = await db
      .from("app_subscription_renewals")
      .delete()
      .in("payment_id", paymentIds);
    if (linkedRenewals.error && !isMissingTableError(linkedRenewals.error)) {
      console.warn("Could not delete linked renewals for deleted payments", linkedRenewals.error);
    }

    const delPay = await db
      .from("app_subscription_payments")
      .delete()
      .in("id", paymentIds)
      .select("id");

    if (!delPay.error) {
      deletedCount += Array.isArray(delPay.data) ? delPay.data.length : paymentIds.length;
    } else if (isMissingTableError(delPay.error)) {
      const idSet = new Set(paymentIds);
      const lists = await readFallbackArrays<PaymentRow>(FALLBACK_PAYMENTS_KEY);
      for (const entry of lists) {
        const filtered = entry.rows.filter((r) => !idSet.has(r.id));
        if (filtered.length !== entry.rows.length) {
          deletedCount += entry.rows.length - filtered.length;
          await supabaseAdmin
            .from("user_store")
            .update({ value: filtered as never, updated_at: new Date().toISOString() })
            .eq("user_id", entry.userId)
            .eq("key", FALLBACK_PAYMENTS_KEY);
        }
      }
      const renLists = await readFallbackArrays<RenewalRow>(FALLBACK_RENEWALS_KEY);
      for (const entry of renLists) {
        const filtered = entry.rows.filter((r) => !r.payment_id || !idSet.has(r.payment_id));
        if (filtered.length !== entry.rows.length) {
          await supabaseAdmin
            .from("user_store")
            .update({ value: filtered as never, updated_at: new Date().toISOString() })
            .eq("user_id", entry.userId)
            .eq("key", FALLBACK_RENEWALS_KEY);
        }
      }
    } else {
      throw new Error("Não foi possível apagar as transações de pagamento.");
    }
  }

  if (renewalIds.length > 0) {
    const delRen = await db
      .from("app_subscription_renewals")
      .delete()
      .in("id", renewalIds)
      .select("id");

    if (!delRen.error) {
      deletedCount += Array.isArray(delRen.data) ? delRen.data.length : renewalIds.length;
    } else if (isMissingTableError(delRen.error)) {
      const idSet = new Set(renewalIds);
      const lists = await readFallbackArrays<RenewalRow>(FALLBACK_RENEWALS_KEY);
      for (const entry of lists) {
        const filtered = entry.rows.filter((r) => !idSet.has(r.id));
        if (filtered.length !== entry.rows.length) {
          deletedCount += entry.rows.length - filtered.length;
          await supabaseAdmin
            .from("user_store")
            .update({ value: filtered as never, updated_at: new Date().toISOString() })
            .eq("user_id", entry.userId)
            .eq("key", FALLBACK_RENEWALS_KEY);
        }
      }
    } else {
      throw new Error("Não foi possível apagar os registros de renovação.");
    }
  }

  return deletedCount;
}

export const listAdminTransactions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const items = await collectAllTransactions();
    return { items };
  });

export const deleteAdminTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deleteTransactionsInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const deletedCount = await deleteHistoryRecords(data.items);
    return { ok: true, deletedCount };
  });

export const clearAdminTransactions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clearTransactionsInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const all = await collectAllTransactions();
    const matched =
      data.mode === "pending_expired"
        ? all.filter((item) => item.status === "pending" || item.status === "expired")
        : filterAdminTransactions(all, {
            search: data.search,
            status: data.status,
            period: data.period,
          });

    if (!matched.length) {
      return { ok: true, deletedCount: 0 };
    }

    const targets = matched.map((item) => ({ source: item.source, id: item.id }));
    const deletedCount = await deleteHistoryRecords(targets);
    return { ok: true, deletedCount };
  });

import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PaidPlanId } from "./license-plans";
import {
  computeBillingVisualStatus,
  resolvePublicPlanOptions,
  validatePublicCheckoutSelection,
  type PublicPlanOption,
  type PublicVisualStatus,
} from "./public-billing";

const tokenSchema = z
  .string()
  .trim()
  .min(16, "Link de assinatura inválido.")
  .max(128, "Link de assinatura inválido.")
  .regex(/^[A-Za-z0-9_-]+$/, "Link de assinatura inválido.");

const getPageInput = z
  .object({
    token: tokenSchema,
  })
  .strict();

const createPixInput = z
  .object({
    token: tokenSchema,
    selectedPlanId: z.string().trim().max(40).nullable().optional(),
    requestId: z.string().trim().min(8).max(120),
  })
  .strict();

const orderActionInput = z
  .object({
    token: tokenSchema,
    orderId: z.string().trim().min(8).max(120),
  })
  .strict();

export interface PublicPixCheckout {
  orderId: string;
  planId: PaidPlanId;
  planName: string;
  amountCents: number;
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
  code: string | null;
  qrImageUrl: string | null;
  expiresAt: string | null;
  isPlanSwitch: boolean;
}

export interface PublicPaymentHistoryItem {
  id: string;
  planName: string;
  amountCents: number;
  method: "Pix";
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
  createdAt: string;
  paidAt: string | null;
}

export interface PublicRenewalHistoryItem {
  id: string;
  planName: string;
  amountCents: number;
  periodStart: string;
  periodEnd: string;
  paidAt: string;
}

export type PublicBillingPageResponse =
  | { found: false }
  | {
      found: true;
      customerName: string;
      subscription: {
        planId: string;
        planName: string;
        cycleLabel: "Mensal";
        amountCents: number;
        status: string;
        visualStatus: PublicVisualStatus;
        statusLabel: string;
        tone: "normal" | "warning" | "danger";
        expiresAt: string | null;
        daysUntilDue: number | null;
        daysLabel: string;
        progressPercent: number;
        isLifetime: boolean;
        customerSince: string;
        renewalCount: number;
        bannerTone: "warning" | "danger" | null;
        bannerText: string | null;
      };
      renewalsEnabled: boolean;
      renewalsDisabledByAdmin: boolean;
      fastdepixConfigured: boolean;
      planOptions: PublicPlanOption[];
      activePix: PublicPixCheckout | null;
      payments: PublicPaymentHistoryItem[];
      renewals: PublicRenewalHistoryItem[];
    };

function formatDisplayName(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "Cliente UpList";
  const withoutDomain = trimmed.includes("@") ? trimmed.split("@")[0] ?? trimmed : trimmed;
  const cleaned = withoutDomain.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Cliente UpList";
  return cleaned
    .split(" ")
    .slice(0, 4)
    .map((part) => (part.length > 0 ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ");
}

async function resolvePublicCustomerIdentity(userId: string): Promise<{
  displayName: string;
  payerPhone: string | null;
  profileCreatedAt: string | null;
}> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [profileRes, authRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("email, phone, created_at")
      .eq("id", userId)
      .maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
  ]);

  const meta = (authRes.data.user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta["full_name"] === "string" && meta["full_name"].trim()) ||
    (typeof meta["name"] === "string" && meta["name"].trim()) ||
    profileRes.data?.email ||
    authRes.data.user?.email ||
    "";

  return {
    displayName: formatDisplayName(rawName),
    payerPhone: profileRes.data?.phone ?? null,
    profileCreatedAt: profileRes.data?.created_at ?? authRes.data.user?.created_at ?? null,
  };
}

function toPublicPix(
  order: {
    id: string;
    plan_id: PaidPlanId;
    plan_name: string;
    amount_cents: number;
    status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
    qr_code_text: string | null;
    qr_code: string | null;
    expires_at: string | null;
  },
  currentPlanId: string,
): PublicPixCheckout {
  return {
    orderId: order.id,
    planId: order.plan_id,
    planName: order.plan_name,
    amountCents: order.amount_cents,
    status: order.status,
    code: order.qr_code_text,
    qrImageUrl: order.qr_code,
    expiresAt: order.expires_at,
    isPlanSwitch: order.plan_id !== currentPlanId,
  };
}

/** Public endpoint (no login required): loads ONLY the single subscription matching `token`. */
export const getPublicBillingPage = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => getPageInput.parse(input))
  .handler(async ({ data }): Promise<PublicBillingPageResponse> => {
    const [
      {
        findSubscriptionByPublicToken,
        findLatestPendingPaymentForUser,
        listPaymentsForUser,
        listRenewalsForUser,
      },
      { readRenewalsEnabled },
      { isFastDePixConfigured },
    ] = await Promise.all([
      import("./subscriptions.server"),
      import("./renewals.server"),
      import("./fastdepix.server"),
    ]);

    const sub = await findSubscriptionByPublicToken(data.token);
    if (!sub) return { found: false };

    const [identity, globalRenewalsEnabled, payments, renewals, latestPending] = await Promise.all([
      resolvePublicCustomerIdentity(sub.user_id),
      readRenewalsEnabled(),
      listPaymentsForUser(sub.user_id, 20),
      listRenewalsForUser(sub.user_id, 20),
      findLatestPendingPaymentForUser(sub.user_id),
    ]);

    const visual = computeBillingVisualStatus({
      status: sub.status,
      expiresAt: sub.expires_at,
      planName: sub.plan_name,
    });

    const renewalsDisabledByAdmin = !globalRenewalsEnabled || sub.renewals_enabled === false;
    const renewalsEnabled = !renewalsDisabledByAdmin && sub.status !== "cancelled" && !visual.isLifetime;

    const planOptions = resolvePublicPlanOptions(sub.plan_id, sub.amount_cents);
    const paidCount = payments.filter((p) => p.status === "paid").length;
    const renewalCount = Math.max(sub.renewal_count ?? 0, renewals.length, paidCount);

    const effectiveAmountCents =
      sub.amount_cents > 0
        ? sub.amount_cents
        : planOptions.find((p) => p.id === sub.plan_id)?.priceCents ?? planOptions[0]?.priceCents ?? 2990;

    return {
      found: true,
      customerName: identity.displayName,
      subscription: {
        planId: sub.plan_id,
        planName: sub.plan_name,
        cycleLabel: "Mensal",
        amountCents: effectiveAmountCents,
        status: sub.status,
        visualStatus: visual.visualStatus,
        statusLabel: visual.statusLabel,
        tone: visual.tone,
        expiresAt: sub.expires_at,
        daysUntilDue: visual.daysUntilDue,
        daysLabel: visual.daysLabel,
        progressPercent: visual.progressPercent,
        isLifetime: visual.isLifetime,
        customerSince: identity.profileCreatedAt ?? sub.created_at,
        renewalCount,
        bannerTone: visual.bannerTone,
        bannerText: visual.bannerText,
      },
      renewalsEnabled,
      renewalsDisabledByAdmin,
      fastdepixConfigured: isFastDePixConfigured(),
      planOptions,
      activePix: renewalsEnabled && latestPending ? toPublicPix(latestPending, sub.plan_id) : null,
      payments: payments.map((p) => ({
        id: p.id,
        planName: p.plan_name,
        amountCents: p.amount_cents,
        method: "Pix" as const,
        status: p.status,
        createdAt: p.created_at,
        paidAt: p.paid_at,
      })),
      renewals: renewals.map((r) => ({
        id: r.id,
        planName: r.plan_name,
        amountCents: r.amount_cents,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        paidAt: r.paid_at,
      })),
    };
  });

/**
 * Public endpoint: generates a FastDePix Pix charge strictly using server-side plan catalog & rules.
 * Never trusts client-supplied prices and never changes the subscription plan until payment is confirmed.
 */
export const createPublicBillingPix = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => createPixInput.parse(input))
  .handler(async ({ data }): Promise<PublicPixCheckout> => {
    const [
      {
        findSubscriptionByPublicToken,
        findLocalPaymentByRequestId,
        createLocalPaymentOrder,
      },
      { readRenewalsEnabled },
      { createFastDePixCharge, resolveWebhookNotificationUrl },
    ] = await Promise.all([
      import("./subscriptions.server"),
      import("./renewals.server"),
      import("./fastdepix.server"),
    ]);

    const sub = await findSubscriptionByPublicToken(data.token);
    if (!sub) {
      throw new Error("Assinatura não encontrada.");
    }

    const globalRenewalsEnabled = await readRenewalsEnabled();
    const selection = validatePublicCheckoutSelection({
      currentPlanId: sub.plan_id,
      currentAmountCents: sub.amount_cents,
      selectedPlanId: data.selectedPlanId,
      globalRenewalsEnabled,
      clientRenewalsEnabled: sub.renewals_enabled !== false,
      status: sub.status,
    });

    // Idempotency: if the same requestId already created a payment for this subscription, reuse it.
    const existingByReq = await findLocalPaymentByRequestId(sub.user_id, data.requestId);
    if (existingByReq) {
      return toPublicPix(existingByReq, sub.plan_id);
    }

    const identity = await resolvePublicCustomerIdentity(sub.user_id);
    const orderId = crypto.randomUUID();
    const tx = await createFastDePixCharge({
      amountCents: selection.amountCents,
      payerName: identity.displayName,
      payerPhone: identity.payerPhone,
      notificationUrl: resolveWebhookNotificationUrl(orderId),
    });

    const expiresAt = tx.expiresAt ?? new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const saved = await createLocalPaymentOrder({
      id: orderId,
      user_id: sub.user_id,
      request_id: data.requestId,
      provider: "fastdepix",
      provider_tx_id: tx.id,
      plan_id: selection.planId,
      plan_name: selection.planName,
      amount_cents: selection.amountCents,
      status: "pending",
      qr_code: tx.qrCode,
      qr_code_text: tx.qrCodeText,
      expires_at: expiresAt,
      paid_at: null,
      settled_at: null,
      end_to_end_id: tx.endToEndId,
    });

    return toPublicPix(saved, sub.plan_id);
  });

/**
 * 5-second background polling endpoint: reads ONLY the local database record.
 * NEVER calls FastDePix automatically.
 */
export const pollPublicBillingPixStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderActionInput.parse(input))
  .handler(async ({ data }) => {
    const {
      findSubscriptionByPublicToken,
      findLocalPaymentById,
      updateLocalPaymentOrder,
    } = await import("./subscriptions.server");

    const sub = await findSubscriptionByPublicToken(data.token);
    if (!sub) {
      throw new Error("Assinatura não encontrada.");
    }

    const order = await findLocalPaymentById(data.orderId, sub.user_id);
    if (!order) {
      throw new Error("Cobrança Pix não encontrada.");
    }

    let status = order.status;
    if (status === "pending" && order.expires_at && Date.parse(order.expires_at) <= Date.now()) {
      const updated = await updateLocalPaymentOrder(order, { status: "expired" });
      status = updated.status;
    }

    return {
      orderId: order.id,
      status,
      paid: status === "paid" || Boolean(order.settled_at),
      expired: status === "expired" || status === "cancelled" || status === "refunded",
    };
  });

/**
 * Manual "Já paguei, verificar" endpoint: queries FastDePix on demand, validates tx ID + exact amount,
 * and settles atomically (`pending -> paid` with `settled_at IS NULL`) to prevent duplicate renewals.
 */
export const verifyPublicBillingPixNow = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => orderActionInput.parse(input))
  .handler(async ({ data }) => {
    const [
      {
        findSubscriptionByPublicToken,
        findLocalPaymentById,
        settleVerifiedSubscriptionPayment,
        updateLocalPaymentOrder,
      },
      {
        getFastDePixTransaction,
        isFastDePixPaidStatus,
        isFastDePixTerminalFailureStatus,
      },
    ] = await Promise.all([
      import("./subscriptions.server"),
      import("./fastdepix.server"),
    ]);

    const sub = await findSubscriptionByPublicToken(data.token);
    if (!sub) {
      throw new Error("Assinatura não encontrada.");
    }

    const order = await findLocalPaymentById(data.orderId, sub.user_id);
    if (!order) {
      throw new Error("Cobrança Pix não encontrada.");
    }

    if (order.status === "paid" || order.settled_at) {
      return {
        orderId: order.id,
        status: "paid" as const,
        paid: true,
        expired: false,
        message: "Pagamento confirmado. Sua assinatura foi renovada.",
      };
    }

    if (order.provider !== "fastdepix" || !order.provider_tx_id) {
      throw new Error("Esta cobrança não pode ser verificada automaticamente.");
    }

    const live = await getFastDePixTransaction(order.provider_tx_id);

    if (String(live.id) !== String(order.provider_tx_id)) {
      const { notifyPaymentErrorNtfy } = await import("./ntfy.server");
      await notifyPaymentErrorNtfy({
        reason: "Transação divergente na verificação pública",
        orderId: order.id,
        providerTxId: order.provider_tx_id,
        userId: order.user_id,
        details: `Esperado ${order.provider_tx_id}, recebido ${live.id}`,
      });
      throw new Error("Transação divergente na verificação do pagamento.");
    }

    if (isFastDePixPaidStatus(live.status)) {
      if (live.amountCents !== order.amount_cents) {
        console.error("FastDePix amount mismatch on public manual check", {
          orderId: order.id,
          expected: order.amount_cents,
          received: live.amountCents,
        });
        const { notifyPaymentErrorNtfy } = await import("./ntfy.server");
        await notifyPaymentErrorNtfy({
          reason: "Valor divergente na verificação pública",
          orderId: order.id,
          providerTxId: order.provider_tx_id,
          userId: order.user_id,
          details: `Esperado ${order.amount_cents} centavos, recebido ${live.amountCents} centavos`,
        });
        throw new Error("Valor divergente na confirmação do pagamento. Fale com o suporte.");
      }

      await settleVerifiedSubscriptionPayment(order, live.endToEndId);
      return {
        orderId: order.id,
        status: "paid" as const,
        paid: true,
        expired: false,
        message: "Pagamento confirmado. Sua assinatura foi renovada.",
      };
    }

    if (isFastDePixTerminalFailureStatus(live.status)) {
      const nextStatus =
        live.status === "refunded"
          ? "refunded"
          : live.status === "expired"
            ? "expired"
            : "cancelled";
      await updateLocalPaymentOrder(order, { status: nextStatus });
      return {
        orderId: order.id,
        status: nextStatus,
        paid: false,
        expired: true,
        message: "Este Pix expirou ou foi cancelado. Gere um novo código Pix para renovar.",
      };
    }

    if (order.expires_at && Date.parse(order.expires_at) <= Date.now()) {
      await updateLocalPaymentOrder(order, { status: "expired" });
      return {
        orderId: order.id,
        status: "expired" as const,
        paid: false,
        expired: true,
        message: "Este Pix expirou. Gere um novo código Pix para renovar.",
      };
    }

    return {
      orderId: order.id,
      status: "pending" as const,
      paid: false,
      expired: false,
      message: "Pagamento ainda não identificado. Se você acabou de pagar, aguarde alguns segundos e tente novamente.",
    };
  });

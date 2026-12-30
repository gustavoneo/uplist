import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isSelfServicePlanId, PLANS, SELF_SERVICE_PLANS, type PaidPlanId } from "./license-plans";

export interface SubscriptionPixCheckout {
  orderId: string;
  planId: PaidPlanId;
  planName: string;
  amountCents: number;
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
  code: string | null;
  qrImageUrl: string | null;
  expiresAt: string | null;
  fulfilled: boolean;
  fulfillmentMessage?: string;
}

const createPixInput = z.object({
  planId: z.enum(["start", "pro", "master", "colaborador"]),
  requestId: z.string().trim().min(8).max(120).optional(),
}).strict();

const checkPixInput = z.object({
  orderId: z.string().trim().min(8).max(120),
}).strict();

export const getSubscriptionPixOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ readRenewalsEnabled }, { readSubscriptionRow, findLatestPendingPaymentForUser }, { isFastDePixConfigured }] = await Promise.all([
      import("./renewals.server"),
      import("./subscriptions.server"),
      import("./fastdepix.server"),
    ]);

    const [globalRenewalsEnabled, subState, pending] = await Promise.all([
      readRenewalsEnabled(context.supabase),
      readSubscriptionRow(context.userId),
      findLatestPendingPaymentForUser(context.userId),
    ]);

    const sub = subState.row;
    const clientRenewalsEnabled = sub ? sub.renewals_enabled !== false : true;
    const renewalsEnabled = globalRenewalsEnabled && clientRenewalsEnabled;

    const plans = [
      ...(sub?.plan_id === "colaborador"
        ? [{
            id: PLANS.colaborador.id as PaidPlanId,
            label: PLANS.colaborador.label,
            fullName: PLANS.colaborador.fullName,
            priceCents: sub.amount_cents > 0 ? sub.amount_cents : PLANS.colaborador.priceCents,
            macs: null as number | null,
            summary: PLANS.colaborador.summary,
          }]
        : []),
      ...SELF_SERVICE_PLANS.map((p) => ({
        id: p.id as PaidPlanId,
        label: p.label,
        fullName: p.fullName,
        priceCents: p.priceCents,
        macs: Number.isFinite(p.macs) ? p.macs : null,
        summary: p.summary,
      })),
    ];

    return {
      renewalsEnabled,
      globalRenewalsEnabled,
      clientRenewalsEnabled,
      fastdepixConfigured: isFastDePixConfigured(),
      currentPlanId: sub?.plan_id ?? null,
      plans,
      pending: pending
        ? {
            orderId: pending.id,
            planId: pending.plan_id,
            planName: pending.plan_name,
            amountCents: pending.amount_cents,
            expiresAt: pending.expires_at,
          }
        : null,
    };
  });

export const createSubscriptionPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createPixInput.parse(input))
  .handler(async ({ context, data }): Promise<SubscriptionPixCheckout> => {
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error) throw new Error("Não foi possível verificar sua conta.");
    if (commercial.data !== null) {
      throw new Error("Sua assinatura é gerenciada pelo seu Master.");
    }

    const [{ assertClientRenewalsAllowed, createLocalPaymentOrder }, { createFastDePixCharge, resolveWebhookNotificationUrl }, { supabaseAdmin }] = await Promise.all([
      import("./subscriptions.server"),
      import("./fastdepix.server"),
      import("@/integrations/supabase/client.server"),
    ]);

    const currentSub = await assertClientRenewalsAllowed(context.userId);

    // Enforce plan eligibility strictly on the server: Colaborador can ONLY be renewed if already assigned by Owner.
    if (data.planId === "colaborador") {
      if (currentSub?.plan_id !== "colaborador") {
        throw new Error("Plano exclusivo do administrador.");
      }
    } else if (!isSelfServicePlanId(data.planId)) {
      throw new Error("Plano inválido.");
    }

    const plan = PLANS[data.planId];
    const amountCents = data.planId === "colaborador" && currentSub && currentSub.amount_cents >= 400
      ? currentSub.amount_cents
      : plan.priceCents;

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email, phone")
      .eq("id", context.userId)
      .maybeSingle();

    const claims = context.claims as { email?: string; user_metadata?: Record<string, unknown> };
    const metaName = typeof claims.user_metadata?.["full_name"] === "string"
      ? claims.user_metadata["full_name"]
      : typeof claims.user_metadata?.["name"] === "string"
        ? claims.user_metadata["name"]
        : (profile?.email ?? claims.email ?? "").split("@")[0];

    const orderId = crypto.randomUUID();
    const tx = await createFastDePixCharge({
      amountCents,
      payerName: metaName || null,
      payerPhone: profile?.phone ?? null,
      notificationUrl: resolveWebhookNotificationUrl(orderId),
    });

    const expiresAt = tx.expiresAt ?? new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const order = await createLocalPaymentOrder({
      id: orderId,
      user_id: context.userId,
      request_id: data.requestId ?? null,
      provider: "fastdepix",
      provider_tx_id: tx.id,
      plan_id: data.planId,
      plan_name: plan.fullName,
      amount_cents: amountCents,
      status: "pending",
      qr_code: tx.qrCode,
      qr_code_text: tx.qrCodeText,
      expires_at: expiresAt,
      paid_at: null,
      settled_at: null,
      end_to_end_id: tx.endToEndId,
    });

    return {
      orderId: order.id,
      planId: order.plan_id,
      planName: order.plan_name,
      amountCents: order.amount_cents,
      status: order.status,
      code: order.qr_code_text,
      qrImageUrl: order.qr_code,
      expiresAt: order.expires_at,
      fulfilled: false,
    };
  });

export const checkSubscriptionPix = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkPixInput.parse(input))
  .handler(async ({ context, data }): Promise<SubscriptionPixCheckout> => {
    const [
      { findLocalPaymentById, settleVerifiedSubscriptionPayment, updateLocalPaymentOrder },
      { getFastDePixTransaction, isFastDePixPaidStatus, isFastDePixTerminalFailureStatus },
    ] = await Promise.all([
      import("./subscriptions.server"),
      import("./fastdepix.server"),
    ]);

    const order = await findLocalPaymentById(data.orderId, context.userId);
    if (!order) throw new Error("Pedido Pix não encontrado.");

    if (order.status === "paid" || order.settled_at) {
      return {
        orderId: order.id,
        planId: order.plan_id,
        planName: order.plan_name,
        amountCents: order.amount_cents,
        status: "paid",
        code: order.qr_code_text,
        qrImageUrl: order.qr_code,
        expiresAt: order.expires_at,
        fulfilled: true,
        fulfillmentMessage: `Assinatura ${order.plan_name} ativada por +30 dias!`,
      };
    }

    if (order.provider_tx_id) {
      const live = await getFastDePixTransaction(order.provider_tx_id);

      if (isFastDePixPaidStatus(live.status)) {
        if (live.amountCents !== order.amount_cents) {
          console.error("FastDePix amount mismatch on poll", {
            orderId: order.id,
            expected: order.amount_cents,
            received: live.amountCents,
          });
          const { notifyPaymentErrorNtfy } = await import("./ntfy.server");
          await notifyPaymentErrorNtfy({
            reason: "Valor divergente na verificação do pagamento",
            orderId: order.id,
            providerTxId: order.provider_tx_id,
            userId: order.user_id,
            details: `Esperado ${order.amount_cents} centavos, recebido ${live.amountCents} centavos`,
          });
          throw new Error("Valor divergente na confirmação do pagamento. Contate o suporte.");
        }
        const { order: settled } = await settleVerifiedSubscriptionPayment(order, live.endToEndId);
        return {
          orderId: settled.id,
          planId: settled.plan_id,
          planName: settled.plan_name,
          amountCents: settled.amount_cents,
          status: "paid",
          code: settled.qr_code_text,
          qrImageUrl: settled.qr_code,
          expiresAt: settled.expires_at,
          fulfilled: true,
          fulfillmentMessage: `Assinatura ${settled.plan_name} ativada por +30 dias!`,
        };
      }

      if (isFastDePixTerminalFailureStatus(live.status)) {
        const nextStatus = live.status === "refunded" ? "refunded" : live.status === "expired" ? "expired" : "cancelled";
        const updated = await updateLocalPaymentOrder(order, { status: nextStatus });
        return {
          orderId: updated.id,
          planId: updated.plan_id,
          planName: updated.plan_name,
          amountCents: updated.amount_cents,
          status: updated.status,
          code: updated.qr_code_text,
          qrImageUrl: updated.qr_code,
          expiresAt: updated.expires_at,
          fulfilled: false,
        };
      }
    }

    return {
      orderId: order.id,
      planId: order.plan_id,
      planName: order.plan_name,
      amountCents: order.amount_cents,
      status: order.status,
      code: order.qr_code_text,
      qrImageUrl: order.qr_code,
      expiresAt: order.expires_at,
      fulfilled: false,
    };
  });

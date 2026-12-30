import { createFileRoute } from "@tanstack/react-router";
import {
  getFastDePixTransaction,
  isFastDePixPaidStatus,
  isFastDePixTerminalFailureStatus,
  verifyFastDePixWebhookSignature,
} from "@/lib/fastdepix.server";
import {
  findLocalPaymentByProviderTxId,
  settleVerifiedSubscriptionPayment,
  updateLocalPaymentOrder,
} from "@/lib/subscriptions.server";

export const Route = createFileRoute("/api/public/fastdepix")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const sig = request.headers.get("x-webhook-signature");

        if (!verifyFastDePixWebhookSignature(rawBody, sig)) {
          return Response.json({ ok: false, error: "Assinatura inválida." }, { status: 401 });
        }

        let body: Record<string, unknown>;
        try {
          body = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          return Response.json({ ok: false, error: "JSON inválido." }, { status: 400 });
        }

        const nested = body["data"] && typeof body["data"] === "object"
          ? (body["data"] as Record<string, unknown>)
          : body;
        const rawTxId = nested["transaction_id"] ?? nested["id"] ?? body["transaction_id"] ?? body["id"];

        if (rawTxId === undefined || rawTxId === null || String(rawTxId).trim() === "") {
          return Response.json({ ok: true, ignored: true });
        }

        const txId = String(rawTxId).trim();
        const order = await findLocalPaymentByProviderTxId(txId);
        if (!order) {
          return Response.json({ ok: true, ignored: true });
        }

        if (order.settled_at || order.status === "paid") {
          return Response.json({ ok: true, alreadySettled: true });
        }

        // Always re-verify the transaction directly with FastDePix before activating any subscription.
        try {
          const live = await getFastDePixTransaction(txId);

          if (isFastDePixPaidStatus(live.status)) {
            if (live.amountCents !== order.amount_cents) {
              console.error("FastDePix webhook amount mismatch", {
                orderId: order.id,
                expected: order.amount_cents,
                received: live.amountCents,
              });
              return Response.json({ ok: false, error: "Valor divergente." }, { status: 409 });
            }
            const { settledNow } = await settleVerifiedSubscriptionPayment(order, live.endToEndId);
            return Response.json({ ok: true, settled: settledNow });
          }

          if (isFastDePixTerminalFailureStatus(live.status)) {
            const nextStatus = live.status === "refunded" ? "refunded" : live.status === "expired" ? "expired" : "cancelled";
            await updateLocalPaymentOrder(order, { status: nextStatus });
            return Response.json({ ok: true, status: nextStatus });
          }

          return Response.json({ ok: true, status: live.status });
        } catch (error) {
          console.error("FastDePix webhook processing error", error);
          return Response.json({ ok: false, error: "Erro ao validar transação." }, { status: 500 });
        }
      },
    },
  },
});

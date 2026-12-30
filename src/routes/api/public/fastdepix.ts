import { createFileRoute } from "@tanstack/react-router";
import {
  getFastDePixTransaction,
  isFastDePixPaidStatus,
  isFastDePixTerminalFailureStatus,
  verifyFastDePixCallbackRequest,
} from "@/lib/fastdepix.server";
import {
  findLocalPaymentById,
  findLocalPaymentByProviderTxId,
  settleVerifiedSubscriptionPayment,
  updateLocalPaymentOrder,
} from "@/lib/subscriptions.server";

export const Route = createFileRoute("/api/public/fastdepix")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const url = new URL(request.url);
        const sig = request.headers.get("x-webhook-signature");

        if (!verifyFastDePixCallbackRequest(url, rawBody, sig)) {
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
        const orderParam = url.searchParams.get("order")?.trim() ?? "";

        let order = rawTxId !== undefined && rawTxId !== null && String(rawTxId).trim() !== ""
          ? await findLocalPaymentByProviderTxId(String(rawTxId).trim())
          : null;

        if (!order && orderParam) {
          order = await findLocalPaymentById(orderParam);
        }

        if (!order || order.provider !== "fastdepix" || !order.provider_tx_id) {
          const {
            findActivationSaleByFastDePix,
            recordFastDePixSalePayment,
          } = await import("@/lib/activation-sale.server");
          const { parseFastDePixSaleTxId } = await import("@/lib/activation-sale");
          const sale = await findActivationSaleByFastDePix(
            rawTxId !== undefined && rawTxId !== null ? String(rawTxId).trim() : null,
            orderParam || null,
          );
          if (!sale) {
            return Response.json({ ok: true, ignored: true });
          }
          if (orderParam && sale.id !== orderParam) {
            return Response.json({ ok: false, error: "Ordem divergente." }, { status: 409 });
          }
          const saleTxId = parseFastDePixSaleTxId(sale.external_id);
          if (!saleTxId) {
            return Response.json({ ok: true, ignored: true });
          }
          if (sale.status === "paid") {
            return Response.json({ ok: true, alreadySettled: true, scope: "activation_sale" });
          }
          try {
            const liveSale = await getFastDePixTransaction(saleTxId);
            if (String(liveSale.id) !== String(saleTxId)) {
              const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server");
              await notifyPaymentErrorNtfy({
                reason: "Transação divergente no webhook da loja de apps",
                orderId: sale.id,
                providerTxId: saleTxId,
                userId: sale.user_id,
                details: `Esperado ${saleTxId}, recebido ${liveSale.id}`,
              });
              return Response.json({ ok: false, error: "Transação divergente." }, { status: 409 });
            }
            if (isFastDePixPaidStatus(liveSale.status) && liveSale.amountCents !== sale.amount_cents) {
              const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server");
              await notifyPaymentErrorNtfy({
                reason: "Valor divergente no webhook da loja de apps",
                orderId: sale.id,
                providerTxId: saleTxId,
                userId: sale.user_id,
                details: `Esperado ${sale.amount_cents} centavos, recebido ${liveSale.amountCents} centavos`,
              });
              return Response.json({ ok: false, error: "Valor divergente." }, { status: 409 });
            }
            const settledSale = await recordFastDePixSalePayment(sale, liveSale);
            return Response.json({ ok: true, settled: settledSale.approved, scope: "activation_sale" });
          } catch (saleErr) {
            console.error("FastDePix activation sale webhook error", saleErr);
            const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server").catch(() => ({ notifyPaymentErrorNtfy: null }));
            if (notifyPaymentErrorNtfy) {
              await notifyPaymentErrorNtfy({
                reason: "Erro ao validar webhook Pix da loja de apps",
                orderId: sale.id,
                providerTxId: saleTxId,
                userId: sale.user_id,
                details: saleErr instanceof Error ? saleErr.message : String(saleErr),
              });
            }
            return Response.json({ ok: false, error: "Erro ao validar transação." }, { status: 500 });
          }
        }

        // If the signed URL named a specific order, ensure it matches the resolved order.
        if (orderParam && order.id !== orderParam) {
          return Response.json({ ok: false, error: "Ordem divergente." }, { status: 409 });
        }

        if (order.settled_at || order.status === "paid") {
          return Response.json({ ok: true, alreadySettled: true });
        }

        // Never trust status or amount from the webhook body: always re-query FastDePix directly.
        try {
          const live = await getFastDePixTransaction(order.provider_tx_id);

          if (String(live.id) !== String(order.provider_tx_id)) {
            console.error("FastDePix webhook tx ID mismatch", {
              orderId: order.id,
              expected: order.provider_tx_id,
              received: live.id,
            });
            const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server");
            await notifyPaymentErrorNtfy({
              reason: "Transação divergente no webhook",
              orderId: order.id,
              providerTxId: order.provider_tx_id,
              userId: order.user_id,
              details: `Esperado ${order.provider_tx_id}, recebido ${live.id}`,
            });
            return Response.json({ ok: false, error: "Transação divergente." }, { status: 409 });
          }

          if (isFastDePixPaidStatus(live.status)) {
            if (live.amountCents !== order.amount_cents) {
              console.error("FastDePix webhook amount mismatch", {
                orderId: order.id,
                expected: order.amount_cents,
                received: live.amountCents,
              });
              const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server");
              await notifyPaymentErrorNtfy({
                reason: "Valor divergente no webhook",
                orderId: order.id,
                providerTxId: order.provider_tx_id,
                userId: order.user_id,
                details: `Esperado ${order.amount_cents} centavos, recebido ${live.amountCents} centavos`,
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
          const { notifyPaymentErrorNtfy } = await import("@/lib/ntfy.server").catch(() => ({ notifyPaymentErrorNtfy: null }));
          if (notifyPaymentErrorNtfy) {
            await notifyPaymentErrorNtfy({
              reason: "Erro ao validar webhook Pix",
              orderId: order.id,
              providerTxId: order.provider_tx_id,
              userId: order.user_id,
              details: error instanceof Error ? error.message : String(error),
            });
          }
          return Response.json({ ok: false, error: "Erro ao validar transação." }, { status: 500 });
        }
      },
    },
  },
});

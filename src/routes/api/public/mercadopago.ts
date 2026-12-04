import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { mpNotificationId, verifyMpSignature } from "@/lib/mercado-pago";

export const Route = createFileRoute("/api/public/mercadopago")({
  server: { handlers: {
    GET: () => Response.json({ service: "UpLIST Pix", ready: !!process.env['MERCADO_PAGO_WEBHOOK_SECRET'] }),
    POST: async ({ request }) => {
      const secret = process.env['MERCADO_PAGO_WEBHOOK_SECRET'];
      if (!secret) return new Response("Not configured", { status: 503 });
      if (!(await verifyMpSignature(request, secret))) return new Response("Unauthorized", { status: 401 });
      const raw = await request.text();
      if (raw.length > 16000) return new Response("Invalid payload", { status: 413 });
      let json: unknown;
      try { json = JSON.parse(raw); } catch { return new Response("Invalid payload", { status: 400 }); }
      const paymentId = z.union([z.string().regex(/^\d{1,30}$/), z.number().int().positive().safe()]).transform(String);
      const modern = z.object({ type: z.literal("payment"), data: z.object({ id: paymentId }) }).safeParse(json);
      const legacy = z.object({ topic: z.literal("payment"), id: paymentId }).safeParse(json);
      const id = mpNotificationId(request);
      const bodyId = modern.success ? modern.data.data.id : legacy.success ? legacy.data.id : null;
      if (!id || bodyId !== id || (modern.success && legacy.success && modern.data.data.id !== legacy.data.id)) return new Response("Invalid payload", { status: 400 });
      try {
        const { mpRequest, recordMpPayment } = await import("@/lib/mercado-pago.server");
        await recordMpPayment(await mpRequest(`/${id}`));
        return new Response("ok");
      } catch {
        console.error("Mercado Pago webhook: payment processing failed");
        return new Response("Unable to process payment", { status: 503 });
      }
    },
  } },
});
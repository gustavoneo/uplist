import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyMpSignature } from "@/lib/mercado-pago";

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
      const parsed = z.object({ type: z.literal("payment"), data: z.object({ id: z.union([z.string().regex(/^\d{1,30}$/), z.number().int().positive()]).transform(String) }) }).safeParse(json);
      if (!parsed.success || parsed.data.data.id !== new URL(request.url).searchParams.get("data.id")) return new Response("Invalid payload", { status: 400 });
      try {
        const { mpRequest, recordMpPayment } = await import("@/lib/mercado-pago.server");
        await recordMpPayment(await mpRequest(`/${parsed.data.data.id}`));
        return new Response("ok");
      } catch { return new Response("Unable to process payment", { status: 503 }); }
    },
  } },
});
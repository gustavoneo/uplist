import { createHash, timingSafeEqual } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { runScheduledWhatsAppBilling } from "@/lib/whatsapp-billing.server";

async function authorizeCron(request: Request): Promise<Response | null> {
  const customSecret = process.env["CRON_SECRET"]?.trim();
  if (customSecret) {
    const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
    const token = match?.[1];
    if (token) {
      const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();
      if (timingSafeEqual(digest(token), digest(customSecret))) {
        return null;
      }
    }
  }
  return authenticateCronRequest(request);
}

export const Route = createFileRoute("/api/public/jobs/whatsapp-billing")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const fail = await authorizeCron(request);
        if (fail) return fail;
        try {
          const result = await runScheduledWhatsAppBilling({ force: false });
          return Response.json({ ok: true, ...result });
        } catch (err) {
          console.error("WhatsApp billing cron error:", err);
          return Response.json(
            { ok: false, error: err instanceof Error ? err.message : "Erro interno no agendador." },
            { status: 500 },
          );
        }
      },
    },
  },
});

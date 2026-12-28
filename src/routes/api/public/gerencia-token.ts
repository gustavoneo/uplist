import { createFileRoute } from "@tanstack/react-router";
import { renewalPushSchema, secretMatches } from "@/lib/gerencia-renewal";

/** Server-to-server endpoint for the VPS token renewer; authenticated by its own shared secret. */
export const Route = createFileRoute("/api/public/gerencia-token")({
  server: { handlers: {
    POST: async ({ request }) => {
      const secret = process.env["GERENCIA_RENEW_SECRET"];
      if (!secret) return new Response("Not configured", { status: 503 });
      if (!secretMatches(request.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });
      const raw = await request.text();
      if (raw.length > 8000) return new Response("Invalid payload", { status: 413 });
      let json: unknown;
      try { json = JSON.parse(raw); } catch { return new Response("Invalid payload", { status: 400 }); }
      const parsed = renewalPushSchema.safeParse(json);
      if (!parsed.success) return new Response("Invalid payload", { status: 400 });
      const svc = await import("@/lib/gerencia-renewal.server");
      try {
        if (parsed.data.action === "status") return Response.json(await svc.storedTokenStatus(), { headers: { "Cache-Control": "no-store" } });
        if (parsed.data.action === "failure") { await svc.reportRenewalFailure(parsed.data.reason); return Response.json({ ok: true }); }
        const result = await svc.acceptRenewedToken(parsed.data.token);
        return Response.json(result, { status: result.ok ? 200 : 422 });
      } catch {
        console.error("gerencia renewal endpoint failed");
        return new Response("Unavailable", { status: 503 });
      }
    },
  } },
});

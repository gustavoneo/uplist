import { createFileRoute } from "@tanstack/react-router";
import { backupAllAccounts } from "@/lib/backup.server";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, x-api-key" };

export const Route = createFileRoute("/api/public/central/backup")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const key = process.env["CENTRAL_API_KEY"];
        if (!key || request.headers.get("x-api-key") !== key) return Response.json({ ok: false, error: "unauthorized" }, { status: 401, headers: cors });
        try { const r = await backupAllAccounts(); return Response.json({ ok: true, ...r }, { headers: cors }); }
        catch (e) { return Response.json({ ok: false, error: (e as Error).message }, { status: 500, headers: cors }); }
      },
    },
  },
});

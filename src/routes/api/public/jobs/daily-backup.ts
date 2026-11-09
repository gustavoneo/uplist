import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { backupAllAccounts } from "@/lib/backup.server";

export const Route = createFileRoute("/api/public/jobs/daily-backup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const fail = await authenticateCronRequest(request);
        if (fail) return fail;
        try { return Response.json({ ok: true, ...(await backupAllAccounts()) }); }
        catch (e) { return Response.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
      },
    },
  },
});

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Event admission for payment links and manual billing reminders; no Central call. */
export const admitRenewal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async () => {
  const { assertRenewalsEnabled } = await import("./renewals.server");
  await assertRenewalsEnabled();
  return { ok: true };
});
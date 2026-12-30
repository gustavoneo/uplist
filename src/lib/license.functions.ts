import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { LicenseState } from "./license";
import { commercialLicense } from "./commercial-license";

export const checkLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<LicenseState> => {
    const { notifyNewClientOnce } = await import("./ntfy.server");
    await notifyNewClientOnce(context.userId);

    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error) throw new Error("Não foi possível verificar seu modelo de acesso.");
    const resolved = commercialLicense(commercial.data);

    const { readRenewalsEnabled } = await import("./renewals.server");
    if (resolved) {
      return { ...resolved, renewals_enabled: await readRenewalsEnabled(context.supabase) };
    }

    const { resolveLocalLicense } = await import("./subscriptions.server");
    return resolveLocalLicense(context.userId, context.claims, context.supabase);
  });

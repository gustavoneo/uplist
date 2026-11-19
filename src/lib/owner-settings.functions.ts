import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";

/** Owner-only: reports whether payment secrets exist, never their values. */
export const readOwnerSettingsStatus = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  return { mercadoPagoToken: !!process.env["MERCADO_PAGO_ACCESS_TOKEN"], mercadoPagoWebhook: !!process.env["MERCADO_PAGO_WEBHOOK_SECRET"] };
});

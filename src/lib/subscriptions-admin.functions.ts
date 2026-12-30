import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import type { LocalSubscriptionStatus } from "./subscriptions.server";
import type { PlanId } from "./license-plans";

type Ctx = { supabase: SupabaseClient; userId: string };

async function ownerOnly(ctx: Ctx) {
  const role = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId).maybeSingle();
  assertMaster(role.data, role.error);
}

const updateSubInput = z.object({
  userId: z.string().uuid("Conta inválida."),
  planId: z.enum(["trial", "start", "pro", "master", "colaborador", "legacy"]),
  status: z.enum(["trial", "active", "expired", "blocked", "pending"]),
  expiresAt: z.string().datetime().nullable(),
  amountCents: z.number().int().min(0).max(1_000_000).optional(),
  renewalsEnabled: z.boolean(),
  notes: z.string().max(500).nullable().optional(),
}).strict();

const extendSubInput = z.object({
  userId: z.string().uuid("Conta inválida."),
  days: z.number().int().min(1).max(3650),
  planId: z.enum(["trial", "start", "pro", "master", "colaborador", "legacy"]).optional(),
  markPaid: z.boolean().optional(),
}).strict();

const toggleGlobalInput = z.object({
  enabled: z.boolean(),
}).strict();

export const listLocalSubscriptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const { listAllLocalSubscriptions } = await import("./subscriptions.server");
    return listAllLocalSubscriptions();
  });

export const updateClientSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateSubInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { adminUpdateClientSubscription } = await import("./subscriptions.server");
    await adminUpdateClientSubscription({
      userId: data.userId,
      planId: data.planId as PlanId,
      status: data.status as LocalSubscriptionStatus,
      expiresAt: data.expiresAt,
      amountCents: data.amountCents,
      renewalsEnabled: data.renewalsEnabled,
      notes: data.notes,
    });
    return { ok: true };
  });

export const extendClientSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => extendSubInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { adminExtendClientSubscription } = await import("./subscriptions.server");
    const extended = await adminExtendClientSubscription({
      userId: data.userId,
      days: data.days,
      planId: data.planId as PlanId | undefined,
      markPaid: data.markPaid,
    });
    try {
      const { notifyManualRenewalNtfy } = await import("./ntfy.server");
      await notifyManualRenewalNtfy({
        userId: data.userId,
        planName: extended.subscription.plan_name,
        amountCents: extended.subscription.amount_cents,
        days: data.days,
        newExpiryIso: extended.periodEnd,
        markPaid: data.markPaid,
      });
    } catch (err) {
      console.warn("Best-effort ntfy manualRenewal error:", err instanceof Error ? err.message : err);
    }
    return { ok: true };
  });

export const setAppGlobalRenewals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => toggleGlobalInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { setGlobalRenewalsEnabled } = await import("./renewals.server");
    await setGlobalRenewalsEnabled(data.enabled, context.userId);
    return { ok: true, enabled: data.enabled };
  });

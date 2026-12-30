import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import {
  brtDateKey,
  normalizeBrPhone,
  TEMPLATE_KEYS,
  whatsappBillingConfigSchema,
  type TemplateKey,
} from "./whatsapp-billing";

type Ctx = { supabase: SupabaseClient; userId: string };

async function ownerOnly(ctx: Ctx) {
  const role = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId).maybeSingle();
  assertMaster(role.data, role.error);
}

const quickSendInput = z.object({
  phone: z.string().trim().min(8, "Informe um número com DDD.").max(30),
  text: z.string().trim().min(1, "Digite a mensagem.").max(3000, "Máximo de 3.000 caracteres."),
}).strict();

const subscriberSendInput = z.object({
  userId: z.string().uuid("Assinante inválido."),
  templateKey: z.enum(["before", "today", "expired", "renewed"]),
}).strict();

const deleteLogInput = z.object({
  id: z.string().uuid("Registro inválido."),
}).strict();

const runCycleInput = z.object({
  force: z.boolean().optional(),
}).strict();

export const getWhatsAppBillingDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const [{ readWhatsAppConfig, listWhatsAppLogs }, { getEvolutionConnectionState }] = await Promise.all([
      import("./whatsapp-billing.server"),
      import("./evolution.server"),
    ]);

    const [config, connection, rawLogs] = await Promise.all([
      readWhatsAppConfig(),
      getEvolutionConnectionState(),
      listWhatsAppLogs(30),
    ]);

    const todayBrt = brtDateKey(new Date());
    const visibleLogs = rawLogs.filter((l) => l.status !== "daily_check");
    const deliveryLogs = visibleLogs.filter((l) => l.status === "sent" || l.status === "failed");
    const delivered30d = deliveryLogs.filter((l) => l.status === "sent").length;
    const failed30d = deliveryLogs.filter((l) => l.status === "failed").length;
    const total30d = deliveryLogs.length;
    const sentToday = deliveryLogs.filter((l) => l.brt_day === todayBrt && l.status === "sent").length;
    const deliveryRate30d = total30d > 0 ? Math.round((delivered30d / total30d) * 100) : 100;

    const activeAutomations = config.billingEnabled
      ? TEMPLATE_KEYS.filter((k) => config.templates[k].active).length
      : 0;

    return {
      config,
      connection,
      kpis: {
        sentToday,
        deliveryRate30d,
        activeAutomations,
        total30d,
        delivered30d,
        failed30d,
      },
      logs: visibleLogs,
    };
  });

export const saveWhatsAppBillingSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => whatsappBillingConfigSchema.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { saveWhatsAppConfig } = await import("./whatsapp-billing.server");
    const saved = await saveWhatsAppConfig(data, context.userId);
    return { ok: true, config: saved };
  });

export const sendQuickWhatsAppMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => quickSendInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    if (!normalizeBrPhone(data.phone)) {
      throw new Error("Número inválido. Informe DDD + 8 ou 9 dígitos.");
    }
    const { sendQuickManualWhatsApp } = await import("./whatsapp-billing.server");
    return sendQuickManualWhatsApp({ phone: data.phone, text: data.text });
  });

export const sendSubscriberWhatsAppTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => subscriberSendInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { sendTemplateToSubscriber } = await import("./whatsapp-billing.server");
    return sendTemplateToSubscriber({
      userId: data.userId,
      templateKey: data.templateKey as TemplateKey,
      mode: "manual",
    });
  });

export const runWhatsAppBillingCycleNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => runCycleInput.parse(input ?? {}))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { runScheduledWhatsAppBilling } = await import("./whatsapp-billing.server");
    return runScheduledWhatsAppBilling({ force: data.force ?? true });
  });

export const deleteWhatsAppLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deleteLogInput.parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { deleteWhatsAppLogById } = await import("./whatsapp-billing.server");
    await deleteWhatsAppLogById(data.id);
    return { ok: true };
  });

export const clearWhatsAppHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const { clearAllWhatsAppLogs } = await import("./whatsapp-billing.server");
    await clearAllWhatsAppLogs();
    return { ok: true };
  });

import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  brtDateKey,
  brtHour,
  composeBillingMessage,
  daysUntilDueBrt,
  DEFAULT_WHATSAPP_CONFIG,
  firstNameOf,
  formatDueDateBrt,
  handledToday,
  mergeWhatsAppConfig,
  normalizeBrPhone,
  templateKeyForDays,
  whatsappBillingConfigSchema,
  type BillingLogMode,
  type BillingLogStatus,
  type SendStyle,
  type TemplateKey,
  type WhatsAppBillingConfig,
  type WhatsAppLogRecord,
} from "./whatsapp-billing";
import {
  getEvolutionConnectionState,
  isPublicHttpsUrl,
  sendEvolutionText,
  sendWhatsAppWithFallback,
} from "./evolution.server";
import { adminUpdateClientSubscription, ensurePublicTokenForUser, listAllLocalSubscriptions } from "./subscriptions.server";
import { PUBLIC_BILLING_ORIGIN, publicSubscriptionUrl } from "./public-billing";
import { readRenewalsEnabled } from "./renewals.server";
import { sendNtfy } from "./ntfy.server";

const FALLBACK_SETTINGS_KEY = "uplist_whatsapp_billing_config_v1";
const FALLBACK_LOGS_KEY = "uplist_whatsapp_billing_logs_v1";
const MAX_FALLBACK_LOGS = 400;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

function dbAny() {
  return supabaseAdmin as unknown as {
    from(table: string): ReturnType<typeof supabaseAdmin.from>;
  };
}

async function resolveOwnerUserId(): Promise<string | null> {
  const res = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .in("role", ["owner", "master"])
    .limit(1)
    .maybeSingle();
  return res.data?.user_id ?? null;
}

export async function readWhatsAppConfig(): Promise<WhatsAppBillingConfig> {
  const res = await dbAny()
    .from("app_whatsapp_settings")
    .select("config")
    .eq("id", true)
    .maybeSingle();

  if (!res.error) {
    return mergeWhatsAppConfig((res.data as { config?: unknown } | null)?.config);
  }
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível carregar as configurações de cobrança WhatsApp.");
  }

  const ownerId = await resolveOwnerUserId();
  if (!ownerId) return DEFAULT_WHATSAPP_CONFIG;

  const fallback = await supabaseAdmin
    .from("user_store")
    .select("value")
    .eq("user_id", ownerId)
    .eq("key", FALLBACK_SETTINGS_KEY)
    .maybeSingle();
  return mergeWhatsAppConfig(fallback.data?.value);
}

export async function saveWhatsAppConfig(
  rawConfig: WhatsAppBillingConfig,
  actorId: string,
): Promise<WhatsAppBillingConfig> {
  const parsed = whatsappBillingConfigSchema.parse({
    ...rawConfig,
    templates: {
      ...rawConfig.templates,
      renewed: { ...rawConfig.templates.renewed, button: "" },
    },
  });

  const now = new Date().toISOString();
  const res = await dbAny()
    .from("app_whatsapp_settings")
    .upsert({ id: true, config: parsed, updated_by: actorId, updated_at: now } as never, { onConflict: "id" });

  if (!res.error) return parsed;
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível salvar as configurações de cobrança WhatsApp.");
  }

  const fallback = await supabaseAdmin.from("user_store").upsert(
    { user_id: actorId, key: FALLBACK_SETTINGS_KEY, value: parsed as never, updated_at: now },
    { onConflict: "user_id,key" },
  );
  if (fallback.error) throw new Error("Não foi possível salvar as configurações de cobrança WhatsApp.");
  return parsed;
}

async function readFallbackLogs(): Promise<WhatsAppLogRecord[]> {
  const ownerId = await resolveOwnerUserId();
  if (!ownerId) return [];
  const res = await supabaseAdmin
    .from("user_store")
    .select("value")
    .eq("user_id", ownerId)
    .eq("key", FALLBACK_LOGS_KEY)
    .maybeSingle();
  return Array.isArray(res.data?.value) ? (res.data.value as unknown as WhatsAppLogRecord[]) : [];
}

async function writeFallbackLogs(logs: WhatsAppLogRecord[]) {
  const ownerId = await resolveOwnerUserId();
  if (!ownerId) return;
  await supabaseAdmin.from("user_store").upsert(
    {
      user_id: ownerId,
      key: FALLBACK_LOGS_KEY,
      value: logs.slice(0, MAX_FALLBACK_LOGS) as never,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,key" },
  );
}

/** Never stores base64 images in logs — records only `has_image: boolean` and safe text preview. */
export async function insertWhatsAppLog(entry: {
  userId?: string | null;
  customerName?: string | null;
  phone?: string | null;
  mode: BillingLogMode;
  templateKey?: TemplateKey | null;
  providerUsed: SendStyle;
  status: BillingLogStatus;
  preview: string;
  error?: string | null;
  hasImage: boolean;
  now?: Date;
}): Promise<WhatsAppLogRecord> {
  const now = entry.now ?? new Date();
  const safePreview = entry.preview
    .replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/gi, "[imagem]")
    .slice(0, 600);

  const row: WhatsAppLogRecord = {
    id: crypto.randomUUID(),
    user_id: entry.userId ?? null,
    customer_name: entry.customerName ?? null,
    phone: entry.phone ?? null,
    mode: entry.mode,
    template_key: entry.templateKey ?? null,
    provider_used: entry.providerUsed,
    status: entry.status,
    preview: safePreview,
    error: entry.error ? entry.error.slice(0, 400) : null,
    has_image: Boolean(entry.hasImage),
    brt_day: brtDateKey(now),
    created_at: now.toISOString(),
  };

  const res = await dbAny().from("app_whatsapp_logs").insert(row as never).select("*").single();
  if (!res.error && res.data) return res.data as WhatsAppLogRecord;
  if (!isMissingTableError(res.error)) {
    console.error("Failed to insert app_whatsapp_logs", res.error);
    return row;
  }

  const existing = await readFallbackLogs();
  await writeFallbackLogs([row, ...existing]);
  return row;
}

export async function listWhatsAppLogs(days = 30): Promise<WhatsAppLogRecord[]> {
  const sinceIso = new Date(Date.now() - days * 86_400_000).toISOString();
  const res = await dbAny()
    .from("app_whatsapp_logs")
    .select("*")
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(500);

  if (!res.error && Array.isArray(res.data)) {
    return res.data as WhatsAppLogRecord[];
  }
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível carregar o histórico de mensagens.");
  }

  const sinceMs = Date.parse(sinceIso);
  const all = await readFallbackLogs();
  return all.filter((l) => Date.parse(l.created_at) >= sinceMs);
}

export async function deleteWhatsAppLogById(id: string): Promise<void> {
  const res = await dbAny().from("app_whatsapp_logs").delete().eq("id", id);
  if (!res.error) return;
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível apagar a mensagem do histórico.");
  }
  const all = await readFallbackLogs();
  await writeFallbackLogs(all.filter((l) => l.id !== id));
}

export async function clearAllWhatsAppLogs(): Promise<void> {
  const res = await dbAny().from("app_whatsapp_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  if (!res.error) return;
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível limpar o histórico.");
  }
  await writeFallbackLogs([]);
}

export function resolveAppBaseUrl(): string {
  const raw = (process.env["APP_URL"] ?? process.env["PUBLIC_APP_URL"] ?? "").trim();
  if (raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === "https:") return u.origin;
    } catch {
      /* fallback below */
    }
  }
  return PUBLIC_BILLING_ORIGIN;
}

/**
 * Resolves the effective image for a template (template image -> default billing image -> null)
 * and builds a public HTTPS thumbnailUrl for `sendButtons` (never data: base64).
 */
export function resolveTemplateMedia(config: WhatsAppBillingConfig, templateKey: TemplateKey) {
  const tplImg = config.templates[templateKey].image?.trim() || null;
  const fallbackImg = config.defaultImage?.trim() || null;
  const effectiveImage = tplImg ?? fallbackImg;
  const mediaKey = tplImg ? templateKey : fallbackImg ? "default" : null;

  let publicThumbnailUrl: string | null = null;
  if (effectiveImage) {
    const directPublic = isPublicHttpsUrl(effectiveImage);
    if (directPublic) {
      publicThumbnailUrl = directPublic;
    } else if (mediaKey) {
      const appUrl = resolveAppBaseUrl();
      publicThumbnailUrl = `${appUrl.replace(/\/+$/, "")}/api/public/whatsapp-media?key=${encodeURIComponent(mediaKey)}`;
    }
  }

  return {
    effectiveImage,
    publicThumbnailUrl,
    hasImage: Boolean(effectiveImage),
  };
}

/** Sends one of the 4 templates to a specific subscriber and records the result in logs. */
export async function sendTemplateToSubscriber(input: {
  userId: string;
  templateKey: TemplateKey;
  mode: BillingLogMode;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const [config, subs] = await Promise.all([readWhatsAppConfig(), listAllLocalSubscriptions()]);
  const target = subs.rows.find((r) => r.userId === input.userId);
  if (!target) throw new Error("Assinante não encontrado.");

  const normalizedPhone = normalizeBrPhone(target.phone);
  if (!normalizedPhone) {
    throw new Error(`O cliente ${target.email} não possui um número de WhatsApp válido cadastrado.`);
  }

  let customerName = firstNameOf(target.email);
  try {
    const { data: au } = await supabaseAdmin.auth.admin.getUserById(target.userId);
    const meta = (au.user?.user_metadata ?? {}) as Record<string, unknown>;
    const full = (typeof meta["full_name"] === "string" && meta["full_name"].trim())
      || (typeof meta["name"] === "string" && meta["name"].trim())
      || target.email;
    customerName = firstNameOf(full);
  } catch {
    /* keep email fallback */
  }

  const template = config.templates[input.templateKey];
  const days = daysUntilDueBrt(target.expiresAt, now) ?? 0;
  const appOrigin = resolveAppBaseUrl();
  const publicToken = await ensurePublicTokenForUser(target.userId);
  const paymentLink = publicSubscriptionUrl(publicToken, appOrigin) ?? `${appOrigin}/assinatura/${encodeURIComponent(publicToken)}`;

  const composed = composeBillingMessage({
    templateKey: input.templateKey,
    template,
    vars: {
      cliente: customerName,
      sistema: "UpList",
      plano: target.planName,
      valorCents: target.amountCents,
      vencimento: formatDueDateBrt(target.expiresAt),
      dias: Math.max(0, days),
      link: paymentLink,
    },
  });

  const media = resolveTemplateMedia(config, input.templateKey);
  const effectiveStyle: SendStyle = input.templateKey === "renewed" ? "link" : config.sendStyle;

  const result = await sendWhatsAppWithFallback({
    phone: normalizedPhone,
    sendStyle: effectiveStyle,
    linkText: composed.linkText,
    image: media.effectiveImage,
    publicThumbnailUrl: media.publicThumbnailUrl,
    buttonDescription: composed.buttonDescription,
    buttonText: composed.buttonLabel,
    buttonUrl: composed.buttonUrl,
  });

  const log = await insertWhatsAppLog({
    userId: target.userId,
    customerName: `${customerName} (${target.email})`,
    phone: normalizedPhone,
    mode: input.mode,
    templateKey: input.templateKey,
    providerUsed: result.providerUsed,
    status: result.ok ? "sent" : "failed",
    preview: composed.linkText,
    error: result.error ?? null,
    hasImage: media.hasImage,
    now,
  });

  return { ok: result.ok, providerUsed: result.providerUsed, error: result.error ?? null, log };
}

/** Sends a manual one-off text message and records it as mode `manual`. */
export async function sendQuickManualWhatsApp(input: { phone: string; text: string }) {
  const normalizedPhone = normalizeBrPhone(input.phone);
  if (!normalizedPhone) {
    throw new Error("Número inválido. Informe DDD + 8 ou 9 dígitos.");
  }

  let ok = true;
  let error: string | null = null;
  try {
    await sendEvolutionText(normalizedPhone, input.text.trim());
  } catch (err) {
    ok = false;
    error = err instanceof Error ? err.message : "Erro ao enviar mensagem.";
  }

  const log = await insertWhatsAppLog({
    userId: null,
    customerName: null,
    phone: normalizedPhone,
    mode: "manual",
    templateKey: null,
    providerUsed: "link",
    status: ok ? "sent" : "failed",
    preview: input.text.trim(),
    error,
    hasImage: false,
  });

  return { ok, error, log };
}

/** Best-effort payment confirmation WhatsApp triggered when a Pix payment is approved. */
export async function triggerPaymentConfirmationWhatsApp(userId: string): Promise<void> {
  try {
    const config = await readWhatsAppConfig();
    if (!config.billingEnabled || !config.templates.renewed.active) return;
    await sendTemplateToSubscriber({
      userId,
      templateKey: "renewed",
      mode: "confirmacao",
    });
  } catch (err) {
    console.warn("Payment confirmation WhatsApp skipped/failed:", err instanceof Error ? err.message : err);
  }
}

/**
 * Scheduled billing engine — designed to run every 3 minutes inside the configured Brasília hour.
 * Processes AT MOST 1 outbound WhatsApp message per invocation so it never times out.
 */
export async function runScheduledWhatsAppBilling(options: { force?: boolean; now?: Date } = {}) {
  const now = options.now ?? new Date();
  const todayBrt = brtDateKey(now);
  const currentHourBrt = brtHour(now);

  const [config, globalRenewals] = await Promise.all([
    readWhatsAppConfig(),
    readRenewalsEnabled(),
  ]);

  if (!config.billingEnabled || !globalRenewals) {
    return { ran: false, reason: "billing_disabled", processed: 0 };
  }

  if (!options.force && currentHourBrt !== config.sendHourBrt) {
    return { ran: false, reason: "outside_scheduled_hour", currentHourBrt, scheduledHourBrt: config.sendHourBrt, processed: 0 };
  }

  const [subsData, recentLogs] = await Promise.all([
    listAllLocalSubscriptions(),
    listWhatsAppLogs(2),
  ]);
  const logsToday = recentLogs.filter((l) => l.brt_day === todayBrt);

  // 1. First execution of the day (`daily_check`): auto-suspend overdue & notify Owner.
  const didDailyCheck = logsToday.some((l) => l.status === "daily_check");
  let suspendedCount = 0;
  if (!didDailyCheck) {
    const dueNotices: string[] = [];
    for (const sub of subsData.rows) {
      if (sub.isOwner || !sub.renewalsEnabled || !sub.expiresAt) continue;
      if (sub.status !== "active" && sub.status !== "pending" && sub.status !== "expired") continue;
      const days = daysUntilDueBrt(sub.expiresAt, now);
      if (days === null) continue;

      if (config.autoSuspend && days < -config.graceDays && sub.status !== "blocked") {
        await adminUpdateClientSubscription({
          userId: sub.userId,
          planId: sub.planId,
          status: "blocked",
          expiresAt: sub.expiresAt,
          amountCents: sub.amountCents,
          renewalsEnabled: sub.renewalsEnabled,
          notes: sub.notes,
        });
        suspendedCount++;
        const clientLabel = `${firstNameOf(sub.email)} (${sub.email}) — ${sub.planName}`;
        void sendNtfy("Assinatura suspensa (UpLIST)", `Suspensa por vencimento: ${clientLabel}`, "warning");
      } else if (config.reminderDays.includes(days)) {
        dueNotices.push(`${firstNameOf(sub.email)} (${sub.planName}): ${days === 0 ? "vence hoje" : days > 0 ? `em ${days}d` : `venceu há ${Math.abs(days)}d`}`);
      }
    }

    await insertWhatsAppLog({
      mode: "auto",
      providerUsed: "link",
      status: "daily_check",
      preview: `Verificação diária (${todayBrt}): ${dueNotices.length} lembrete(s) elegível(is), ${suspendedCount} suspensão(ões).`,
      hasImage: false,
      now,
    });

    if (dueNotices.length > 0) {
      void sendNtfy("Resumo de vencimentos UpLIST", dueNotices.slice(0, 8).join("\n"), "calendar");
    }
  }

  // 2. Collect pending subscribers matching configured reminderDays who are not yet handled today.
  const pendingQueue = subsData.rows.filter((sub) => {
    if (sub.isOwner) return false;
    if (!sub.renewalsEnabled) return false;
    if (sub.status === "blocked") return false;
    if (!normalizeBrPhone(sub.phone)) return false;
    const days = daysUntilDueBrt(sub.expiresAt, now);
    if (days === null || !config.reminderDays.includes(days)) return false;

    const subLogsToday = logsToday.filter((l) => l.user_id === sub.userId);
    return !handledToday(subLogsToday, config.maxAttempts);
  });

  if (pendingQueue.length === 0) {
    return { ran: true, reason: "nothing_pending", processed: 0, suspendedCount };
  }

  // 3. Check Evolution API connection state BEFORE burning any subscriber attempt.
  const conn = await getEvolutionConnectionState();
  if (!conn.online) {
    const alreadyWarnedOfflineToday = logsToday.some((l) => l.status === "offline");
    if (!alreadyWarnedOfflineToday) {
      const msg = `WhatsApp desconectado (${conn.state}). ${pendingQueue.length} cobrança(s) aguardando envio.`;
      await insertWhatsAppLog({
        mode: "auto",
        providerUsed: "link",
        status: "offline",
        preview: msg,
        error: conn.error ?? `Estado da instância: ${conn.state}`,
        hasImage: false,
        now,
      });
      void sendNtfy("WhatsApp desconectado (UpLIST)", msg, "rotating_light");
    }
    return { ran: true, reason: "wa_offline", pending: pendingQueue.length, processed: 0, suspendedCount };
  }

  // 4. Process AT MOST 1 subscriber per run to keep execution fast.
  const nextSub = pendingQueue[0]!;
  const days = daysUntilDueBrt(nextSub.expiresAt, now) ?? 0;
  const templateKey = templateKeyForDays(days);
  const template = config.templates[templateKey];

  if (!template.active) {
    await insertWhatsAppLog({
      userId: nextSub.userId,
      customerName: `${firstNameOf(nextSub.email)} (${nextSub.email})`,
      phone: normalizeBrPhone(nextSub.phone),
      mode: "auto",
      templateKey,
      providerUsed: config.sendStyle,
      status: "skipped",
      preview: `Modelo '${templateKey}' com envio automático desativado.`,
      hasImage: false,
      now,
    });
    return { ran: true, reason: "wa_skipped", processed: 1, userId: nextSub.userId, suspendedCount };
  }

  const sent = await sendTemplateToSubscriber({
    userId: nextSub.userId,
    templateKey,
    mode: "auto",
    now,
  });

  return {
    ran: true,
    reason: sent.ok ? "auto_sent" : "auto_failed",
    processed: 1,
    userId: nextSub.userId,
    providerUsed: sent.providerUsed,
    error: sent.error,
    remainingInQueue: pendingQueue.length - 1,
    suspendedCount,
  };
}

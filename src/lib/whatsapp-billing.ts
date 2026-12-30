import { z } from "zod";
import { formatBrl } from "./license-plans";

export type TemplateKey = "before" | "today" | "expired" | "renewed";
export type SendStyle = "link" | "botao";
export type BillingLogMode = "auto" | "manual" | "teste" | "confirmacao";
export type BillingLogStatus = "sent" | "failed" | "skipped" | "offline" | "daily_check";

export const TEMPLATE_KEYS: readonly TemplateKey[] = ["before", "today", "expired", "renewed"];

export const TEMPLATE_META: Record<TemplateKey, { label: string; shortLabel: string; description: string; emoji: string; usesButton: boolean }> = {
  before: {
    label: "Lembrete antes de vencer",
    shortLabel: "Antes de vencer",
    description: "Disparado nos dias positivos configurados (ex.: 3, 2 e 1 dia antes).",
    emoji: "⏰",
    usesButton: true,
  },
  today: {
    label: "Lembrete no dia do vencimento",
    shortLabel: "Dia do vencimento",
    description: "Disparado no dia exato do vencimento (dia 0).",
    emoji: "📅",
    usesButton: true,
  },
  expired: {
    label: "Aviso de assinatura vencida",
    shortLabel: "Vencida",
    description: "Disparado nos dias negativos configurados após o vencimento (ex.: -1).",
    emoji: "🚨",
    usesButton: true,
  },
  renewed: {
    label: "Confirmação de renovação",
    shortLabel: "Renovada",
    description: "Enviada automaticamente quando o pagamento Pix é confirmado.",
    emoji: "✅",
    usesButton: false,
  },
};

export const TEMPLATE_VARIABLES = [
  { key: "{cliente}", label: "Primeiro nome do cliente" },
  { key: "{sistema}", label: "Nome do sistema (UpList)" },
  { key: "{plano}", label: "Nome do plano" },
  { key: "{valor}", label: "Valor formatado (R$ 0,00)" },
  { key: "{vencimento}", label: "Data de vencimento (DD/MM/AAAA)" },
  { key: "{dias}", label: "Dias até vencer (mín. 0)" },
  { key: "{link}", label: "Link de pagamento/renovação" },
] as const;

export const messageTemplateSchema = z.object({
  text: z.string().trim().min(1, "Informe o texto do modelo.").max(3000, "Máximo de 3.000 caracteres."),
  image: z.string().max(2_500_000).nullable().default(null),
  active: z.boolean().default(true),
  button: z.string().trim().max(25, "Máximo de 25 caracteres no botão.").default(""),
});

export type MessageTemplate = z.infer<typeof messageTemplateSchema>;

export const whatsappBillingConfigSchema = z.object({
  sendStyle: z.enum(["link", "botao"]).default("link"),
  reminderDays: z
    .array(z.number().int().min(-30).max(60))
    .max(20)
    .default([3, 2, 1, 0, -1]),
  sendHourBrt: z.number().int().min(0).max(23).default(9),
  graceDays: z.number().int().min(0).max(30).default(3),
  autoSuspend: z.boolean().default(false),
  maxAttempts: z.number().int().min(1).max(10).default(3),
  billingEnabled: z.boolean().default(true),
  defaultImage: z.string().max(2_500_000).nullable().default(null),
  templates: z.object({
    before: messageTemplateSchema,
    today: messageTemplateSchema,
    expired: messageTemplateSchema,
    renewed: messageTemplateSchema,
  }),
});

export type WhatsAppBillingConfig = z.infer<typeof whatsappBillingConfigSchema>;

export interface WhatsAppLogRecord {
  id: string;
  user_id: string | null;
  customer_name: string | null;
  phone: string | null;
  mode: BillingLogMode;
  template_key: TemplateKey | null;
  provider_used: SendStyle;
  status: BillingLogStatus;
  preview: string;
  error: string | null;
  has_image: boolean;
  brt_day: string;
  created_at: string;
}

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppBillingConfig = {
  sendStyle: "link",
  reminderDays: [3, 2, 1, 0, -1],
  sendHourBrt: 9,
  graceDays: 3,
  autoSuspend: false,
  maxAttempts: 3,
  billingEnabled: true,
  defaultImage: null,
  templates: {
    before: {
      text: "Olá, *{cliente}*! 👋\n\nSua assinatura *{plano}* no *{sistema}* vence em *{dias} dia(s)* ({vencimento}).\nValor: *{valor}*\n\nPara evitar interrupções, renove agora pelo link abaixo:\n{link}",
      image: null,
      active: true,
      button: "Renove Agora 🔥",
    },
    today: {
      text: "Olá, *{cliente}*! 📅\n\nHoje ({vencimento}) é o vencimento do seu plano *{plano}* no *{sistema}* ({valor}).\n\nClique abaixo para renovar via Pix com liberação imediata:\n{link}",
      image: null,
      active: true,
      button: "Renove Agora 🔥",
    },
    expired: {
      text: "Olá, *{cliente}*! 🚨\n\nSua assinatura *{plano}* no *{sistema}* venceu em *{vencimento}*.\nValor para reativação: *{valor}*\n\nRegularize pelo link abaixo para liberar seu acesso na hora:\n{link}",
      image: null,
      active: true,
      button: "Regularizar Agora",
    },
    renewed: {
      text: "Olá, *{cliente}*! ✅\n\nRecebemos a confirmação do seu pagamento de *{valor}* para o plano *{plano}* no *{sistema}*.\nSeu acesso está renovado até *{vencimento}*.\n\nObrigado pela confiança!",
      image: null,
      active: true,
      button: "",
    },
  },
};

export function mergeWhatsAppConfig(raw: unknown): WhatsAppBillingConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_WHATSAPP_CONFIG;
  const obj = raw as Record<string, unknown>;
  const rawTemplates = (obj["templates"] && typeof obj["templates"] === "object"
    ? obj["templates"]
    : {}) as Record<string, unknown>;

  const merged = {
    ...DEFAULT_WHATSAPP_CONFIG,
    ...obj,
    templates: {
      before: { ...DEFAULT_WHATSAPP_CONFIG.templates.before, ...(rawTemplates["before"] as object | undefined) },
      today: { ...DEFAULT_WHATSAPP_CONFIG.templates.today, ...(rawTemplates["today"] as object | undefined) },
      expired: { ...DEFAULT_WHATSAPP_CONFIG.templates.expired, ...(rawTemplates["expired"] as object | undefined) },
      renewed: { ...DEFAULT_WHATSAPP_CONFIG.templates.renewed, ...(rawTemplates["renewed"] as object | undefined), button: "" },
    },
  };

  const parsed = whatsappBillingConfigSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_WHATSAPP_CONFIG;
}

/**
 * Normalizes a Brazilian WhatsApp number accepting DDD + 8 or 9 digits
 * (with or without country code 55). Never blocks 8-digit numbers.
 * Returns "55DDXXXXXXXX" or "55DDXXXXXXXXX", or null if invalid.
 */
export function normalizeBrPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.replace(/^0+/, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return null;
}

export function formatBrPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return "Sem telefone";
  const normalized = normalizeBrPhone(raw);
  if (!normalized) return raw;
  const local = normalized.slice(2);
  const ddd = local.slice(0, 2);
  const num = local.slice(2);
  const split = num.length === 9 ? 5 : 4;
  return `(${ddd}) ${num.slice(0, split)}-${num.slice(split)}`;
}

/** Returns YYYY-MM-DD in Brasília timezone (America/Sao_Paulo, UTC-3). */
export function brtDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Returns current hour (0..23) in Brasília timezone (America/Sao_Paulo). */
export function brtHour(now = new Date()): number {
  const str = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const parsed = Number.parseInt(str, 10);
  return Number.isFinite(parsed) ? parsed % 24 : 0;
}

/**
 * Computes exact whole-day difference between expiration date and today in Brasília timezone (UTC-3).
 * Positive = days before expiry, 0 = due today, negative = days after expiry.
 */
export function daysUntilDueBrt(expiresAtIso: string | null | undefined, now = new Date()): number | null {
  if (!expiresAtIso) return null;
  const ts = Date.parse(expiresAtIso);
  if (!Number.isFinite(ts)) return null;
  const dueDay = brtDateKey(new Date(ts));
  const todayDay = brtDateKey(now);
  const dueMs = Date.parse(`${dueDay}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDay}T00:00:00Z`);
  return Math.round((dueMs - todayMs) / 86_400_000);
}

export function formatDueDateBrt(expiresAtIso: string | null | undefined): string {
  if (!expiresAtIso) return "—";
  const ts = Date.parse(expiresAtIso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ts));
}

export function templateKeyForDays(days: number): Exclude<TemplateKey, "renewed"> {
  if (days > 0) return "before";
  if (days === 0) return "today";
  return "expired";
}

export interface TemplateVariablesInput {
  cliente: string;
  sistema?: string;
  plano: string;
  valorCents: number;
  vencimento: string;
  dias: number;
  link: string;
}

export function firstNameOf(nameOrEmail: string | null | undefined): string {
  const clean = (nameOrEmail ?? "").trim();
  if (!clean) return "Cliente";
  if (clean.includes("@")) {
    const local = clean.split("@")[0] ?? "Cliente";
    const word = local.replace(/[._-]+/g, " ").trim().split(/\s+/)[0] ?? "Cliente";
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  const word = clean.split(/\s+/)[0] ?? "Cliente";
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function fillTemplateVariables(text: string, vars: TemplateVariablesInput): string {
  const safeDays = Math.max(0, Math.trunc(vars.dias));
  const map: Record<string, string> = {
    "{cliente}": firstNameOf(vars.cliente),
    "{sistema}": vars.sistema?.trim() || "UpList",
    "{plano}": vars.plano || "UpLIST",
    "{valor}": formatBrl(vars.valorCents),
    "{vencimento}": vars.vencimento || "—",
    "{dias}": String(safeDays),
    "{link}": vars.link,
  };
  return text.replace(/\{(cliente|sistema|plano|valor|vencimento|dias|link)\}/gi, (match) => {
    return map[match.toLowerCase()] ?? match;
  });
}

export interface ComposedBillingMessage {
  /** Final text for link mode (and automatic fallback when button fails). Always includes link for billing templates. */
  linkText: string;
  /** Description for sendButtons mode (without duplicating the raw URL). */
  buttonDescription: string;
  /** Optional button label (trimmed, max 25 chars). */
  buttonLabel: string;
  /** URL for button action. */
  buttonUrl: string;
}

/**
 * Composes both link-mode text and button-mode description safely:
 * - For billing templates (before, today, expired), guarantees the payment link is ALWAYS included even if `{link}` was removed.
 * - Highlights `button` in bold above the link in link mode (`*Renove Agora 🔥*\n<url>`).
 * - Strips raw URL duplication in `buttonDescription` when sending with a URL button.
 */
export function composeBillingMessage(input: {
  templateKey: TemplateKey;
  template: Pick<MessageTemplate, "text" | "button">;
  vars: TemplateVariablesInput;
}): ComposedBillingMessage {
  const isBilling = input.templateKey !== "renewed";
  const buttonLabel = isBilling ? (input.template.button ?? "").trim().slice(0, 25) : "";
  const link = input.vars.link.trim();

  const rawHasLinkPlaceholder = /\{link\}/i.test(input.template.text);
  let linkText = fillTemplateVariables(input.template.text, input.vars).trim();

  if (isBilling && link) {
    const highlightedBlock = buttonLabel ? `*${buttonLabel}*\n${link}` : link;
    if (!rawHasLinkPlaceholder && !linkText.includes(link)) {
      linkText = `${linkText}\n\n${highlightedBlock}`.trim();
    } else if (buttonLabel && linkText.includes(link) && !linkText.includes(`*${buttonLabel}*`)) {
      linkText = linkText.replace(link, highlightedBlock);
    }
  }

  // For sendButtons mode: avoid repeating the raw URL inside the description body.
  const withoutLinkVar = input.template.text.replace(/\{link\}/gi, "");
  let buttonDescription = fillTemplateVariables(withoutLinkVar, input.vars)
    .split(link)
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!buttonDescription) {
    buttonDescription = linkText;
  }

  return {
    linkText,
    buttonDescription,
    buttonLabel: buttonLabel || "Renovar Agora",
    buttonUrl: link,
  };
}

/**
 * Determines whether a subscription has already been handled today for automatic reminders.
 * Returns true if any log today is `sent` (auto_sent) or `skipped` (wa_skipped),
 * OR if `failed` (auto_failed) count reached `maxAttempts`.
 * Notice: `offline` (wa_offline) NEVER burns an attempt!
 */
export function handledToday(
  logsTodayForSubscriber: Array<{ status: BillingLogStatus; mode?: BillingLogMode }>,
  maxAttempts: number,
): boolean {
  const limit = Math.max(1, maxAttempts);
  let failures = 0;
  for (const log of logsTodayForSubscriber) {
    if (log.mode && log.mode !== "auto") continue;
    if (log.status === "sent" || log.status === "skipped") return true;
    if (log.status === "failed") failures++;
  }
  return failures >= limit;
}

export function parseReminderDaysInput(raw: string): number[] {
  const parts = raw
    .split(/[,\s;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isInteger(n) && n >= -30 && n <= 60);
  const unique = [...new Set(parts)];
  unique.sort((a, b) => b - a);
  return unique;
}

import { z } from "zod";

/** Browser-safe ntfy helpers and shared configuration schema; auth tokens stay server-side only. */
export const NTFY_HOST = "https://ntfy.sh";
export const DEFAULT_NTFY_SERVER = "https://ntfy.sh";
export const DEFAULT_NTFY_TOPIC = "uplist-vendas-apps";
export const NTFY_NOTIFIED_KEY = "uplist.ntfy-new-client";
export const NEW_ACCOUNT_WINDOW_MS = 864e5;

export type NtfyPriority = "min" | "low" | "default" | "high" | "urgent";

export type NtfyEventKey = "paymentApproved" | "appActivation" | "newSignup" | "manualRenewal" | "paymentError";

export interface NtfyEventsConfig {
  paymentApproved: boolean;
  appActivation: boolean;
  newSignup: boolean;
  manualRenewal: boolean;
  paymentError: boolean;
}

export interface NtfySendStatus {
  ok: boolean;
  at: string;
  title: string;
  error: string | null;
}

export interface NtfySettingsConfig {
  enabled: boolean;
  serverUrl: string;
  topic: string;
  events: NtfyEventsConfig;
}

export interface NtfySettingsPublicState extends NtfySettingsConfig {
  hasToken: boolean;
  tokenHint: string | null;
  tokenSource: "painel" | "env" | null;
  lastStatus: NtfySendStatus | null;
}

export const DEFAULT_NTFY_EVENTS: NtfyEventsConfig = {
  paymentApproved: true,
  appActivation: true,
  newSignup: true,
  manualRenewal: true,
  paymentError: true,
};

export const DEFAULT_NTFY_SETTINGS: NtfySettingsConfig = {
  enabled: true,
  serverUrl: DEFAULT_NTFY_SERVER,
  topic: DEFAULT_NTFY_TOPIC,
  events: DEFAULT_NTFY_EVENTS,
};

export function isNtfyTopic(topic: string | undefined | null): topic is string {
  return !!topic && /^[A-Za-z0-9_-]{3,64}$/.test(topic.trim());
}

export function normalizeNtfyServerUrl(raw: string | undefined | null): string | null {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    if (parsed.search || parsed.hash) return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function isNewAccount(createdAt: string | null | undefined, now = Date.now()) {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t >= 0 && now - t <= NEW_ACCOUNT_WINDOW_MS;
}

export function newClientMessage(c: {
  name?: string | null | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  origin: string;
}) {
  return [
    `Nome: ${c.name || "—"}`,
    `E-mail: ${c.email || "—"}`,
    `Telefone: ${c.phone || "—"}`,
    `Origem: ${c.origin}`,
  ].join("\n");
}

export function mergeNtfySettings(raw: unknown): NtfySettingsConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawEvents = obj["events"] && typeof obj["events"] === "object" ? (obj["events"] as Record<string, unknown>) : {};
  const serverUrl = normalizeNtfyServerUrl(typeof obj["serverUrl"] === "string" ? obj["serverUrl"] : null) ?? DEFAULT_NTFY_SERVER;
  const rawTopic = typeof obj["topic"] === "string" ? obj["topic"].trim() : "";
  const topic = isNtfyTopic(rawTopic) ? rawTopic : DEFAULT_NTFY_TOPIC;

  return {
    enabled: typeof obj["enabled"] === "boolean" ? obj["enabled"] : DEFAULT_NTFY_SETTINGS.enabled,
    serverUrl,
    topic,
    events: {
      paymentApproved: typeof rawEvents["paymentApproved"] === "boolean" ? rawEvents["paymentApproved"] : DEFAULT_NTFY_EVENTS.paymentApproved,
      appActivation: typeof rawEvents["appActivation"] === "boolean" ? rawEvents["appActivation"] : DEFAULT_NTFY_EVENTS.appActivation,
      newSignup: typeof rawEvents["newSignup"] === "boolean" ? rawEvents["newSignup"] : DEFAULT_NTFY_EVENTS.newSignup,
      manualRenewal: typeof rawEvents["manualRenewal"] === "boolean" ? rawEvents["manualRenewal"] : DEFAULT_NTFY_EVENTS.manualRenewal,
      paymentError: typeof rawEvents["paymentError"] === "boolean" ? rawEvents["paymentError"] : DEFAULT_NTFY_EVENTS.paymentError,
    },
  };
}

export const ntfySettingsInputSchema = z
  .object({
    enabled: z.boolean(),
    serverUrl: z
      .string()
      .trim()
      .min(1, "Informe o servidor ntfy.")
      .max(200, "URL do servidor muito longa.")
      .refine((v) => normalizeNtfyServerUrl(v) !== null, {
        message: "Use uma URL HTTPS válida (ex.: https://ntfy.sh), sem usuário, senha ou parâmetros.",
      })
      .transform((v) => normalizeNtfyServerUrl(v)!),
    topic: z
      .string()
      .trim()
      .refine((v) => isNtfyTopic(v), {
        message: "Use apenas letras, números, hífen ou underscore (3 a 64 caracteres).",
      }),
    events: z.object({
      paymentApproved: z.boolean(),
      appActivation: z.boolean(),
      newSignup: z.boolean(),
      manualRenewal: z.boolean(),
      paymentError: z.boolean(),
    }),
    /** Optional token write-only field: omit/empty keeps existing token; clearToken=true removes it. */
    token: z.string().trim().max(500).optional(),
    clearToken: z.boolean().optional(),
  })
  .strict();

export const NTFY_EVENT_LABELS: Record<NtfyEventKey, { title: string; description: string }> = {
  paymentApproved: {
    title: "Pagamento aprovado / venda confirmada",
    description: "Aviso imediato com nome do cliente, plano, valor e novo vencimento.",
  },
  appActivation: {
    title: "Ativação de aplicativos (venda e fornecedor)",
    description: "Avisa quando o cliente paga, quando há pagamento pendente ao fornecedor (com botão de link) e quando o app é ativado.",
  },
  newSignup: {
    title: "Novo cadastro",
    description: "Aviso quando uma nova conta conclui o cadastro no UpList.",
  },
  manualRenewal: {
    title: "Nova renovação manual",
    description: "Aviso quando o administrador renova ou estende uma assinatura manualmente.",
  },
  paymentError: {
    title: "Erro de pagamento",
    description: "Alerta se houver divergência de valor, transação ou erro na confirmação Pix.",
  },
};

import {
  DEFAULT_NTFY_SERVER,
  DEFAULT_NTFY_TOPIC,
  NTFY_NOTIFIED_KEY,
  isNewAccount,
  isNtfyTopic,
  mergeNtfySettings,
  newClientMessage,
  normalizeNtfyServerUrl,
  ntfySettingsInputSchema,
  type NtfyEventKey,
  type NtfyPriority,
  type NtfySendStatus,
  type NtfySettingsConfig,
  type NtfySettingsPublicState,
} from "./ntfy";
import { formatPhone } from "./iptv";

const NTFY_SECRET_PROVIDER = "ntfy";
const NTFY_SECRET_BINDING = "ntfy-auth-token";
const FALLBACK_SETTINGS_KEY = "uplist_ntfy_settings_v1";
const FALLBACK_STATUS_KEY = "uplist_ntfy_last_status_v1";
const NTFY_TIMEOUT_MS = 8_000;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

function dbAny() {
  return import("@/integrations/supabase/client.server").then(({ supabaseAdmin }) => ({
    supabaseAdmin,
    db: supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> },
  }));
}

async function resolveOwnerUserId(): Promise<string | null> {
  const { supabaseAdmin } = await dbAny();
  const res = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .in("role", ["owner", "master"])
    .limit(1)
    .maybeSingle();
  return res.data?.user_id ?? null;
}

function sanitizeHeaderValue(value: string, maxLen = 240): string {
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, maxLen);
}

function parseLastStatus(raw: unknown): NtfySendStatus | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o["ok"] !== "boolean" || typeof o["at"] !== "string") return null;
  return {
    ok: o["ok"],
    at: o["at"],
    title: typeof o["title"] === "string" ? o["title"] : "",
    error: typeof o["error"] === "string" ? o["error"] : null,
  };
}

/** Reads encrypted optional ntfy auth token (panel secret wins over NTFY_TOKEN env var). Never returned to browsers. */
export async function readNtfyAuthToken(): Promise<{
  token: string | null;
  tokenHint: string | null;
  tokenSource: "painel" | "env" | null;
}> {
  try {
    const { supabaseAdmin } = await dbAny();
    const row = await supabaseAdmin
      .from("owner_integration_secrets")
      .select("token_ciphertext, token_hint")
      .eq("provider", NTFY_SECRET_PROVIDER)
      .maybeSingle();

    if (row.data?.token_ciphertext) {
      try {
        const { openSession } = await import("./panel-session.server");
        const opened = openSession(row.data.token_ciphertext, NTFY_SECRET_PROVIDER, NTFY_SECRET_BINDING);
        if (opened) {
          return {
            token: opened,
            tokenHint: row.data.token_hint ?? `…${opened.slice(-4)}`,
            tokenSource: "painel",
          };
        }
      } catch {
        /* unreadable ciphertext: fall back to env */
      }
    }
  } catch {
    /* table missing or unavailable: fall back to env */
  }

  const envToken = process.env["NTFY_TOKEN"]?.trim() || "";
  if (envToken) {
    return {
      token: envToken,
      tokenHint: `…${envToken.slice(-4)}`,
      tokenSource: "env",
    };
  }
  return { token: null, tokenHint: null, tokenSource: null };
}

/** Reads ntfy settings from app_ntfy_settings (with resilient fallback to user_store under Owner ID). */
export async function readNtfySettingsInternal(): Promise<{
  config: NtfySettingsConfig;
  lastStatus: NtfySendStatus | null;
}> {
  try {
    const { supabaseAdmin, db } = await dbAny();
    const res = await db
      .from("app_ntfy_settings")
      .select("config, last_status")
      .eq("id", true)
      .maybeSingle();

    if (!res.error) {
      const data = res.data as { config?: unknown; last_status?: unknown } | null;
      const envTopic = process.env["NTFY_TOPIC"]?.trim();
      const baseConfig = data?.config
        ? mergeNtfySettings(data.config)
        : mergeNtfySettings({
            enabled: true,
            serverUrl: DEFAULT_NTFY_SERVER,
            topic: isNtfyTopic(envTopic) ? envTopic : DEFAULT_NTFY_TOPIC,
          });
      return {
        config: baseConfig,
        lastStatus: parseLastStatus(data?.last_status),
      };
    }

    if (!isMissingTableError(res.error)) {
      console.error("Failed to read app_ntfy_settings", res.error);
    }

    const ownerId = await resolveOwnerUserId();
    if (!ownerId) {
      const envTopic = process.env["NTFY_TOPIC"]?.trim();
      return {
        config: mergeNtfySettings({
          enabled: true,
          serverUrl: DEFAULT_NTFY_SERVER,
          topic: isNtfyTopic(envTopic) ? envTopic : DEFAULT_NTFY_TOPIC,
        }),
        lastStatus: null,
      };
    }

    const [cfgRes, statusRes] = await Promise.all([
      supabaseAdmin.from("user_store").select("value").eq("user_id", ownerId).eq("key", FALLBACK_SETTINGS_KEY).maybeSingle(),
      supabaseAdmin.from("user_store").select("value").eq("user_id", ownerId).eq("key", FALLBACK_STATUS_KEY).maybeSingle(),
    ]);

    const envTopic = process.env["NTFY_TOPIC"]?.trim();
    const config = cfgRes.data?.value
      ? mergeNtfySettings(cfgRes.data.value)
      : mergeNtfySettings({
          enabled: true,
          serverUrl: DEFAULT_NTFY_SERVER,
          topic: isNtfyTopic(envTopic) ? envTopic : DEFAULT_NTFY_TOPIC,
        });

    return {
      config,
      lastStatus: parseLastStatus(statusRes.data?.value),
    };
  } catch (err) {
    console.error("ntfy settings read error", err);
    return {
      config: mergeNtfySettings({ enabled: true, serverUrl: DEFAULT_NTFY_SERVER, topic: DEFAULT_NTFY_TOPIC }),
      lastStatus: null,
    };
  }
}

export async function readNtfyPublicState(): Promise<NtfySettingsPublicState> {
  const [{ config, lastStatus }, auth] = await Promise.all([
    readNtfySettingsInternal(),
    readNtfyAuthToken(),
  ]);
  return {
    ...config,
    hasToken: Boolean(auth.token),
    tokenHint: auth.tokenHint,
    tokenSource: auth.tokenSource,
    lastStatus,
  };
}

async function persistNtfyLastStatus(status: NtfySendStatus): Promise<void> {
  try {
    const { supabaseAdmin, db } = await dbAny();
    const now = new Date().toISOString();
    const res = await db
      .from("app_ntfy_settings")
      .update({ last_status: status, updated_at: now } as never)
      .eq("id", true);

    if (!res.error) return;
    if (!isMissingTableError(res.error)) return;

    const ownerId = await resolveOwnerUserId();
    if (!ownerId) return;
    await supabaseAdmin.from("user_store").upsert(
      { user_id: ownerId, key: FALLBACK_STATUS_KEY, value: status as never, updated_at: now },
      { onConflict: "user_id,key" },
    );
  } catch (err) {
    console.error("Failed to record ntfy last status", err);
  }
}

export async function saveNtfySettingsServer(rawInput: unknown, actorId: string): Promise<NtfySettingsPublicState> {
  const parsed = ntfySettingsInputSchema.parse(rawInput);
  const config: NtfySettingsConfig = {
    enabled: parsed.enabled,
    serverUrl: parsed.serverUrl,
    topic: parsed.topic,
    events: parsed.events,
  };

  const { supabaseAdmin, db } = await dbAny();
  const now = new Date().toISOString();

  // Save non-secret config in app_ntfy_settings (or user_store fallback).
  const res = await db
    .from("app_ntfy_settings")
    .upsert({ id: true, config, updated_by: actorId, updated_at: now } as never, { onConflict: "id" });

  if (res.error) {
    if (!isMissingTableError(res.error)) {
      throw new Error("Não foi possível salvar as configurações do ntfy.");
    }
    const fallback = await supabaseAdmin.from("user_store").upsert(
      { user_id: actorId, key: FALLBACK_SETTINGS_KEY, value: config as never, updated_at: now },
      { onConflict: "user_id,key" },
    );
    if (fallback.error) throw new Error("Não foi possível salvar as configurações do ntfy.");
  }

  // Handle optional encrypted token separately so it is never mixed into readable config JSON.
  if (parsed.clearToken) {
    await supabaseAdmin.from("owner_integration_secrets").delete().eq("provider", NTFY_SECRET_PROVIDER);
  } else if (parsed.token && parsed.token.trim().length > 0) {
    const cleanToken = parsed.token.replace(/^Bearer\s+/i, "").trim();
    if (cleanToken.length < 4) {
      throw new Error("Token ntfy muito curto.");
    }
    const { sealSession } = await import("./panel-session.server");
    const tokenCiphertext = sealSession(cleanToken, NTFY_SECRET_PROVIDER, NTFY_SECRET_BINDING);
    const savedSecret = await supabaseAdmin.from("owner_integration_secrets").upsert(
      {
        provider: NTFY_SECRET_PROVIDER,
        token_ciphertext: tokenCiphertext,
        token_hint: `…${cleanToken.slice(-4)}`,
        updated_by: actorId,
        updated_at: now,
      },
      { onConflict: "provider" },
    );
    if (savedSecret.error) {
      throw new Error("Configurações salvas, mas não foi possível proteger o token ntfy.");
    }
  }

  return readNtfyPublicState();
}

export interface NtfyNotificationInput {
  title: string;
  message: string;
  priority?: NtfyPriority;
  tags?: string;
  clickUrl?: string | null;
  actions?: string | null;
  event?: NtfyEventKey;
  /** Bypasses enabled/event toggles (used strictly for the Owner test button). */
  bypassEnabledCheck?: boolean;
}

export interface NtfyNotificationResult {
  ok: boolean;
  skipped?: boolean;
  statusCode?: number;
  error: string | null;
  at: string;
  serverUrl: string;
  topic: string;
}

/**
 * Central server-side ntfy dispatcher (`POST {serverUrl}/{topic}`).
 * Uses an 8-second timeout, never throws, records last send status, and never blocks payment confirmation.
 */
export async function sendNtfyNotification(input: NtfyNotificationInput): Promise<NtfyNotificationResult> {
  const at = new Date().toISOString();
  const [{ config }, auth] = await Promise.all([
    readNtfySettingsInternal(),
    readNtfyAuthToken(),
  ]);

  const serverUrl = normalizeNtfyServerUrl(config.serverUrl) ?? DEFAULT_NTFY_SERVER;
  const topic = isNtfyTopic(config.topic) ? config.topic.trim() : DEFAULT_NTFY_TOPIC;

  if (!input.bypassEnabledCheck) {
    if (!config.enabled) {
      return { ok: false, skipped: true, error: "Notificações ntfy desativadas.", at, serverUrl, topic };
    }
    if (input.event && !config.events[input.event]) {
      return { ok: false, skipped: true, error: `Evento '${input.event}' desativado.`, at, serverUrl, topic };
    }
  }

  const headers: Record<string, string> = {
    Title: sanitizeHeaderValue(input.title, 180),
    Priority: input.priority ?? "default",
    Tags: sanitizeHeaderValue(input.tags ?? "bell", 120),
  };

  if (input.clickUrl) {
    const safeClick = sanitizeHeaderValue(input.clickUrl, 400);
    if (safeClick.startsWith("https://")) {
      headers["Click"] = safeClick;
    }
  }

  if (input.actions) {
    headers["Actions"] = sanitizeHeaderValue(input.actions, 1024);
  }

  if (auth.token) {
    headers["Authorization"] = `Bearer ${auth.token}`;
  }

  const endpoint = `${serverUrl}/${encodeURIComponent(topic)}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      body: input.message,
      headers,
      signal: AbortSignal.timeout(NTFY_TIMEOUT_MS),
    });
    await res.body?.cancel().catch(() => undefined);

    if (res.ok) {
      const status: NtfySendStatus = { ok: true, at, title: input.title, error: null };
      await persistNtfyLastStatus(status);
      return { ok: true, statusCode: res.status, error: null, at, serverUrl, topic };
    }

    const errMsg = `ntfy respondeu HTTP ${res.status}`;
    console.error("ntfy send rejected", { status: res.status, topic, event: input.event ?? "general" });
    await persistNtfyLastStatus({ ok: false, at, title: input.title, error: errMsg });
    return { ok: false, statusCode: res.status, error: errMsg, at, serverUrl, topic };
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const errMsg = isTimeout
      ? "Tempo esgotado (8s) ao contatar o servidor ntfy."
      : err instanceof Error
        ? err.message
        : "Falha de rede ao enviar notificação ntfy.";
    console.error("ntfy send failed", { topic, event: input.event ?? "general", error: errMsg });
    await persistNtfyLastStatus({ ok: false, at, title: input.title, error: errMsg });
    return { ok: false, error: errMsg, at, serverUrl, topic };
  }
}

/** Backwards-compatible wrapper used by existing server modules. */
export async function sendNtfy(title: string, message: string, tags = "bust_in_silhouette"): Promise<boolean> {
  const result = await sendNtfyNotification({ title, message, tags });
  return result.ok;
}

/** At most once per account: an atomic user_store claim prevents duplicate notifications across tabs/requests. */
export async function notifyNewClientOnce(userId: string) {
  try {
    const { config } = await readNtfySettingsInternal();
    if (!config.enabled || !config.events.newSignup) return;

    const { supabaseAdmin } = await dbAny();
    const { data: au } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (!au.user || !isNewAccount(au.user.created_at)) return;
    const meta = (au.user.user_metadata ?? {}) as Record<string, string>;
    const [pre, preAcc] = await Promise.all([
      supabaseAdmin.from("profiles").select("phone").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_accounts").select("contact_phone").eq("reseller_id", userId).maybeSingle(),
    ]);
    // Wait for the phone (Google signups save it on the mandatory screen) so the alert is complete.
    if (!pre.data?.phone && !preAcc.data?.contact_phone && !meta["phone"]) return;
    const claim = await supabaseAdmin
      .from("user_store")
      .upsert(
        { user_id: userId, key: NTFY_NOTIFIED_KEY, value: { at: new Date().toISOString() } },
        { onConflict: "user_id,key", ignoreDuplicates: true },
      )
      .select("user_id");
    if (claim.error || !claim.data?.length) return;
    const [profile, roles, master, account] = await Promise.all([
      supabaseAdmin.from("profiles").select("email,phone").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_masters").select("id").eq("user_id", userId).maybeSingle(),
      supabaseAdmin.from("reseller_accounts").select("master_id,contact_phone").eq("reseller_id", userId).maybeSingle(),
    ]);
    if (roles.data || master.data) return; // Owner/Masters are not clients
    let origin = "Cadastro direto";
    if (account.data?.master_id) {
      const m = await supabaseAdmin
        .from("reseller_masters")
        .select("display_name")
        .eq("id", account.data.master_id)
        .maybeSingle();
      origin = `Indicação de ${m.data?.display_name || "Master"}`;
    }
    const phone = profile.data?.phone || account.data?.contact_phone || meta["phone"] || null;
    await sendNtfyNotification({
      title: "Novo cliente no UpLIST",
      message: newClientMessage({
        name: meta["full_name"] || meta["name"],
        email: profile.data?.email ?? au.user.email,
        phone: phone ? formatPhone(phone) : null,
        origin,
      }),
      priority: "default",
      tags: "bust_in_silhouette",
      clickUrl: "https://uplist.site/master?section=accounts",
      event: "newSignup",
    });
  } catch (e) {
    console.error("ntfy notify failed", e);
  }
}

function fmtBrl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function fmtDateBrt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
  }).format(new Date(ts));
}

async function resolveNtfyCustomerLabel(userId: string): Promise<string> {
  try {
    const { supabaseAdmin } = await dbAny();
    const [profileRes, authRes] = await Promise.all([
      supabaseAdmin.from("profiles").select("email").eq("id", userId).maybeSingle(),
      supabaseAdmin.auth.admin.getUserById(userId).catch(() => ({ data: { user: null } })),
    ]);
    const meta = (authRes.data.user?.user_metadata ?? {}) as Record<string, unknown>;
    const name =
      (typeof meta["full_name"] === "string" && meta["full_name"].trim()) ||
      (typeof meta["name"] === "string" && meta["name"].trim()) ||
      null;
    const email = profileRes.data?.email || authRes.data.user?.email || null;
    if (name && email) return `${name} (${email})`;
    return name || email || userId;
  } catch {
    return userId;
  }
}

export async function notifyPaymentApprovedNtfy(params: {
  userId: string;
  planName: string;
  amountCents: number;
  newExpiryIso: string | null;
  orderId?: string;
}): Promise<void> {
  try {
    const customer = await resolveNtfyCustomerLabel(params.userId);
    const lines = [
      `Cliente: ${customer}`,
      `Plano: ${params.planName}`,
      `Valor: ${fmtBrl(params.amountCents)}`,
      `Novo vencimento: ${fmtDateBrt(params.newExpiryIso)}`,
    ];
    if (params.orderId) lines.push(`Pedido: ${params.orderId}`);
    await sendNtfyNotification({
      title: "Pagamento Pix confirmado",
      message: lines.join("\n"),
      priority: "high",
      tags: "moneybag",
      clickUrl: "https://uplist.site/master?section=transactions",
      event: "paymentApproved",
    });
  } catch (err) {
    console.warn("ntfy paymentApproved notify error:", err instanceof Error ? err.message : err);
  }
}

export async function notifyManualRenewalNtfy(params: {
  userId: string;
  planName: string;
  amountCents: number;
  days: number;
  newExpiryIso: string | null;
  markPaid?: boolean;
}): Promise<void> {
  try {
    const customer = await resolveNtfyCustomerLabel(params.userId);
    const lines = [
      `Cliente: ${customer}`,
      `Plano: ${params.planName}`,
      `Adicionado: +${params.days} dia(s)${params.markPaid ? " (pago)" : ""}`,
      `Valor: ${fmtBrl(params.amountCents)}`,
      `Novo vencimento: ${fmtDateBrt(params.newExpiryIso)}`,
    ];
    await sendNtfyNotification({
      title: "Renovação manual realizada",
      message: lines.join("\n"),
      priority: "default",
      tags: "calendar",
      clickUrl: "https://uplist.site/master?section=transactions",
      event: "manualRenewal",
    });
  } catch (err) {
    console.warn("ntfy manualRenewal notify error:", err instanceof Error ? err.message : err);
  }
}

export async function notifyPaymentErrorNtfy(params: {
  reason: string;
  orderId?: string | null;
  providerTxId?: string | null;
  userId?: string | null;
  details?: string | null;
}): Promise<void> {
  try {
    const lines = [`Motivo: ${params.reason}`];
    if (params.userId) {
      const customer = await resolveNtfyCustomerLabel(params.userId);
      lines.push(`Cliente: ${customer}`);
    }
    if (params.orderId) lines.push(`Pedido: ${params.orderId}`);
    if (params.providerTxId) lines.push(`TX: ${params.providerTxId}`);
    if (params.details) lines.push(`Detalhes: ${params.details}`);
    await sendNtfyNotification({
      title: "Erro em pagamento Pix",
      message: lines.join("\n"),
      priority: "high",
      tags: "warning",
      clickUrl: "https://uplist.site/master?section=transactions",
      event: "paymentError",
    });
  } catch (err) {
    console.warn("ntfy paymentError notify error:", err instanceof Error ? err.message : err);
  }
}


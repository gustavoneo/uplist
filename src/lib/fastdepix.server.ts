import crypto from "node:crypto";

const DEFAULT_FASTDEPIX_BASE_URL = "https://fastdepix.space/api/v1";
const REQUEST_TIMEOUT_MS = 20_000;

export interface FastDePixTransaction {
  id: string;
  amountCents: number;
  status: string;
  qrCode: string | null;
  qrCodeText: string | null;
  expiresAt: string | null;
  endToEndId: string | null;
}

function getBaseUrl(): string {
  const raw = (process.env["FASTDEPIX_API_URL"] ?? DEFAULT_FASTDEPIX_BASE_URL).trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("FASTDEPIX_API_URL inválida.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("FASTDEPIX_API_URL deve usar HTTPS.");
  }
  return parsed.toString().replace(/\/+$/, "");
}

export function isFastDePixConfigured(): boolean {
  return Boolean(process.env["FASTDEPIX_API_KEY"]?.trim());
}

function getApiKey(): string {
  const key = process.env["FASTDEPIX_API_KEY"]?.trim();
  if (!key) {
    throw new Error("Gateway FastDePix não configurado no servidor (FASTDEPIX_API_KEY ausente).");
  }
  return key;
}

function parseFastDePixDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const normalized = raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`;
  const ts = Date.parse(normalized);
  if (Number.isFinite(ts)) return new Date(ts).toISOString();
  const fallback = Date.parse(raw);
  return Number.isFinite(fallback) ? new Date(fallback).toISOString() : null;
}

function parseTransaction(payload: Record<string, unknown>): FastDePixTransaction {
  const data = (payload["data"] && typeof payload["data"] === "object"
    ? payload["data"]
    : payload) as Record<string, unknown>;

  const rawId = data["id"] ?? data["transaction_id"];
  if (rawId === undefined || rawId === null || String(rawId).trim() === "") {
    throw new Error("Resposta inválida do FastDePix: ID da transação ausente.");
  }

  const rawAmount = Number(data["amount"]);
  const amountCents = Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) : 0;

  return {
    id: String(rawId),
    amountCents,
    status: String(data["status"] ?? "pending").toLowerCase(),
    qrCode: typeof data["qr_code"] === "string" ? data["qr_code"] : null,
    qrCodeText: typeof data["qr_code_text"] === "string" ? data["qr_code_text"] : null,
    expiresAt: parseFastDePixDate(data["qr_code_expires_at"] ?? data["expires_at"]),
    endToEndId: typeof data["end_to_end_id"] === "string" ? data["end_to_end_id"] : null,
  };
}

function extractApiError(payload: Record<string, unknown>, status: number): string {
  if (typeof payload["message"] === "string" && payload["message"].trim()) {
    return payload["message"].trim();
  }
  if (typeof payload["error"] === "string" && payload["error"].trim()) {
    return payload["error"].trim();
  }
  return `FastDePix retornou erro HTTP ${status}.`;
}

export function isFastDePixPaidStatus(status: string): boolean {
  const normalized = status.toLowerCase();
  return normalized === "paid" || normalized === "approved";
}

export function isFastDePixTerminalFailureStatus(status: string): boolean {
  const normalized = status.toLowerCase();
  return normalized === "expired" || normalized === "cancelled" || normalized === "refunded";
}

export async function createFastDePixCharge(input: {
  amountCents: number;
  payerName?: string | null;
  payerPhone?: string | null;
  notificationUrl?: string | null;
}): Promise<FastDePixTransaction> {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 400) {
    throw new Error("Valor mínimo para cobrança Pix é R$ 4,00.");
  }

  const key = getApiKey();
  const baseUrl = getBaseUrl();

  const body: Record<string, unknown> = {
    amount: Number((input.amountCents / 100).toFixed(2)),
  };
  if (input.payerPhone) {
    const digits = input.payerPhone.replace(/\D/g, "");
    if (digits.length >= 10) body["payer_phone"] = digits;
  }
  if (input.notificationUrl) {
    body["notification_url"] = input.notificationUrl;
  }
  if (input.payerName && input.payerName.trim().length >= 2) {
    body["user"] = { name: input.payerName.trim().slice(0, 80) };
  }

  const response = await fetch(`${baseUrl}/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || payload["success"] === false) {
    console.error("FastDePix create transaction failed", { status: response.status, message: payload["message"] });
    throw new Error(extractApiError(payload, response.status));
  }

  return parseTransaction(payload);
}

export async function getFastDePixTransaction(providerTxId: string): Promise<FastDePixTransaction> {
  const key = getApiKey();
  const baseUrl = getBaseUrl();

  const response = await fetch(`${baseUrl}/transactions/${encodeURIComponent(providerTxId)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || payload["success"] === false) {
    throw new Error(extractApiError(payload, response.status));
  }

  return parseTransaction(payload);
}

/** Verifies X-Webhook-Signature (HMAC-SHA256) when FASTDEPIX_WEBHOOK_SECRET is configured. */
export function verifyFastDePixWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env["FASTDEPIX_WEBHOOK_SECRET"]?.trim();
  if (!secret) return true; // Live API re-verification is still enforced on every webhook event.
  if (!signatureHeader) return false;

  const provided = signatureHeader.trim().replace(/^sha256=/i, "");
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function resolveWebhookNotificationUrl(): string | null {
  const raw = (process.env["APP_URL"] ?? process.env["PUBLIC_APP_URL"] ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    return `${parsed.origin}/api/public/fastdepix`;
  } catch {
    return null;
  }
}

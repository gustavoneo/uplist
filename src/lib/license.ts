export const CENTRAL = "https://painel.forgent.pro";
export const CACHE_MAX_MS = 24 * 60 * 60 * 1000;
export const RENEWALS_DISABLED = "Renovações desativadas pelo administrador.";
export const RENEWALS_NOTICE = "Renovações desativadas pelo administrador. Não é possível renovar no momento.";

export interface LicenseResult {
  valid: boolean;
  allowed?: boolean;
  renewals_enabled?: boolean;
  status: string;
  expires_at: string | null;
  paid_until?: string | null;
  message: string;
  plan_name?: string | null;
  reminder?: string | null;
  renew_url?: string | null;
  days_until_due?: number | null;
}

export const LICENSE_POLL_MS = 60_000;

export function parseCentralLicense(v: Record<string, unknown>): LicenseResult {
  return {
    valid: v["valid"] === true && v["allowed"] !== false,
    renewals_enabled: v["renewals_enabled"] !== false,
    ...(typeof v["allowed"] === "boolean" ? { allowed: v["allowed"] } : {}),
    status: String(v["status"] ?? ""),
    expires_at: typeof v["expires_at"] === "string" ? v["expires_at"] : typeof v["paid_until"] === "string" ? v["paid_until"] : null,
    paid_until: typeof v["paid_until"] === "string" ? v["paid_until"] : null,
    message: String(v["message"] ?? ""),
    plan_name: typeof v["plan_name"] === "string" ? v["plan_name"] : null,
    reminder: typeof v["reminder"] === "string" ? v["reminder"].trim() : "",
    renew_url: typeof v["renew_url"] === "string" ? v["renew_url"] : null,
    days_until_due: typeof v["days_until_due"] === "number" && Number.isFinite(v["days_until_due"]) ? v["days_until_due"] : null,
  };
}

export function licenseWarning(l: LicenseResult) {
  if (l.renewals_enabled === false) return null;
  if ("model" in l && l.model && l.model !== "direct") return null;
  const message = l.reminder?.trim();
  if (!l.valid || l.allowed === false || !message) return null;
  const test = message.includes("AVISO DE TESTE");
  const tone = test ? "early" : l.days_until_due === 0 ? "due" : l.days_until_due === 1 ? "tomorrow" : l.days_until_due === 2 ? "soon" : "early";
  return { message, test, tone } as const;
}

export interface LicenseState extends LicenseResult { token: string | null; offline: boolean; trial: boolean; needsPhone?: boolean; phoneVerified?: boolean; model?: "direct" | "owner" | "commercial_master" | "commercial_reseller"; scope?: "app" | "management"; deviceLimit?: number | null; masterContact?: string | null }

/** Presentation only: never changes the authenticated license gate. */
export function subscriptionDetails(license: LicenseState, now = new Date()) {
  const date = license.trial ? license.expires_at : license.paid_until ?? license.expires_at;
  const timestamp = date ? Date.parse(date) : NaN;
  // Central represents lifetime access with a named plan or its 2099 expiry sentinel.
  // This is presentation only; never infer lifetime from a missing payment link.
  const plan = license.plan_name?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ?? "";
  const lifetime = !license.trial && license.valid && license.allowed !== false && license.status === "active"
    && (/\bvitalicio\b/.test(plan) || (Number.isFinite(timestamp) && new Date(timestamp).getUTCFullYear() === 2099));
  const days = license.days_until_due ?? (Number.isFinite(timestamp) ? Math.ceil((timestamp - +now) / 864e5) : null);
  const tone = license.status === "expired" || (days !== null && days <= 0) ? "expired"
    : license.status === "pending" ? "pending"
    : days !== null && days <= 3 ? "warning" : "normal";
  let renewalUrl: string | null = null;
  try {
    const url = new URL(license.renew_url ?? "");
    if (license.renewals_enabled !== false && (!license.model || license.model === "direct") && url.protocol === "https:" && url.origin === CENTRAL && !url.username && !url.password) renewalUrl = url.href;
  } catch { /* Missing or invalid Central link: do not invent an account destination. */ }
  return { days, tone, date: Number.isFinite(timestamp) ? date : null, renewalUrl, lifetime };
}

export const payUrl = (token: string | null) => `${CENTRAL}/assinatura/${token ?? ""}`;

/** Decide what to use when the Central could not be reached: never block for a connection failure. */
export function offlineFallback(cache: LicenseResult | null, checkedAt: string | null, now = new Date()): LicenseResult {
  if (cache && checkedAt && +now - +new Date(checkedAt) <= CACHE_MAX_MS) return cache;
  return { valid: true, status: "unknown", expires_at: null, message: "Central indisponível", renewals_enabled: cache?.renewals_enabled !== false };
}

/** Days until expiry (rounded up), or null. */
export function daysLeft(expiresAt: string | null, now = new Date()): number | null {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((+new Date(expiresAt) - +now) / 864e5));
}

/** Warning banner text when 3 days or fewer remain. */
export function warningText(l: { valid: boolean; expires_at: string | null; trial: boolean }, now = new Date()): string | null {
  if (!l.valid) return null;
  const d = daysLeft(l.expires_at, now);
  if (d === null || d > 3) return null;
  return l.trial ? `Seu teste grátis termina em ${d} dia(s)` : `Seu acesso vence em ${d} dia(s)`;
}

export const BANNER_DISMISS_KEY = "renewal-banner-dismissed";
export const BANNER_DISMISS_ACCOUNT_KEY = "renewal-banner-dismissed-account";

/** Local date as YYYY-MM-DD, used to remember when the renewal banner was closed. */
export function localDateKey(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Value stored when the client closes the banner: today + days left (e.g. "2026-11-12|3"). */
export function bannerDismissValue(days: number | null, now = new Date()): string {
  return `${localDateKey(now)}|${days ?? ""}`;
}

/** The banner stays hidden only while the stored day and day-count still match. */
export function isBannerDismissed(stored: string | null, days: number | null, now = new Date()): boolean {
  return stored === bannerDismissValue(days, now);
}

export const TRIAL_MS = 3 * 864e5;

/** The free trial lasts exactly 3 days (72h) from sign-up, even if the Central grants until end of day. */
export function capTrial(r: LicenseResult, createdAt: string, now = new Date()): LicenseResult {
  const end = new Date(+new Date(createdAt) + TRIAL_MS);
  if (r.expires_at && +new Date(r.expires_at) <= +end) return r;
  const expires_at = end.toISOString();
  if (+now >= +end) return { ...r, valid: false, status: "expired", expires_at, message: "Seu teste grátis de 3 dias terminou. Assine para continuar." };
  return { ...r, expires_at };
}

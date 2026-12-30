import type { PlanId } from "./license-plans";

export const CACHE_MAX_MS = 24 * 60 * 60 * 1000;
export const RENEWALS_DISABLED = "Renovações desativadas pelo administrador.";
export const RENEWALS_NOTICE = "Renovações desativadas pelo administrador. Não é possível renovar no momento.";

export interface LicenseResult {
  valid: boolean;
  allowed?: boolean;
  renewals_enabled?: boolean;
  client_renewals_enabled?: boolean;
  global_renewals_enabled?: boolean;
  status: string;
  expires_at: string | null;
  paid_until?: string | null;
  last_payment_at?: string | null;
  message: string;
  plan_id?: PlanId;
  plan_name?: string | null;
  amount_cents?: number | null;
  reminder?: string | null;
  renew_url?: string | null;
  public_token?: string | null;
  days_until_due?: number | null;
}

export const LICENSE_POLL_MS = 60_000;

export function licenseWarning(l: LicenseResult) {
  if (l.renewals_enabled === false) return null;
  if ("model" in l && l.model && l.model !== "direct") return null;
  const message = l.reminder?.trim();
  if (!l.valid || l.allowed === false || !message) return null;
  const test = message.includes("AVISO DE TESTE");
  const tone = test ? "early" : l.days_until_due === 0 ? "due" : l.days_until_due === 1 ? "tomorrow" : l.days_until_due === 2 ? "soon" : "early";
  return { message, test, tone } as const;
}

export interface LicenseState extends LicenseResult {
  token: string | null;
  offline: boolean;
  trial: boolean;
  needsPhone?: boolean;
  phoneVerified?: boolean;
  model?: "direct" | "owner" | "commercial_master" | "commercial_reseller";
  scope?: "app" | "management";
  deviceLimit?: number | null;
  masterContact?: string | null;
}

/** Presentation only: never changes the authenticated license gate. */
export function subscriptionDetails(license: LicenseState, now = new Date()) {
  const date = license.trial ? license.expires_at : license.paid_until ?? license.expires_at;
  const timestamp = date ? Date.parse(date) : NaN;
  const plan = license.plan_name?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ?? "";
  const lifetime = !license.trial && license.valid && license.allowed !== false && license.status === "active"
    && (/\bvitalicio\b/.test(plan) || (Number.isFinite(timestamp) && new Date(timestamp).getUTCFullYear() === 2099));
  const days = license.days_until_due ?? (Number.isFinite(timestamp) ? Math.ceil((timestamp - +now) / 864e5) : null);
  const tone = license.status === "blocked" || license.status === "expired" || (days !== null && days <= 0) ? "expired"
    : license.status === "pending" ? "pending"
    : days !== null && days <= 3 ? "warning" : "normal";
  return { days, tone, date: Number.isFinite(timestamp) ? date : null, renewalUrl: null as string | null, lifetime };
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

/** The free trial lasts exactly 3 days (72h) from sign-up. */
export function capTrial(r: LicenseResult, createdAt: string, now = new Date()): LicenseResult {
  const end = new Date(+new Date(createdAt) + TRIAL_MS);
  if (r.expires_at && +new Date(r.expires_at) <= +end) return r;
  const expires_at = end.toISOString();
  if (+now >= +end) return { ...r, valid: false, status: "expired", expires_at, message: "Seu teste grátis de 3 dias terminou. Assine para continuar." };
  return { ...r, expires_at };
}

export const CENTRAL = "https://painel.forgent.pro";
export const CACHE_MAX_MS = 24 * 60 * 60 * 1000;

export interface LicenseResult {
  valid: boolean;
  status: string;
  expires_at: string | null;
  message: string;
  plan_name?: string | null;
}

export interface LicenseState extends LicenseResult { token: string | null; offline: boolean; trial: boolean }

export const payUrl = (token: string | null) => `${CENTRAL}/assinatura/${token ?? ""}`;

/** Decide what to use when the Central could not be reached: never block for a connection failure. */
export function offlineFallback(cache: LicenseResult | null, checkedAt: string | null, now = new Date()): LicenseResult {
  if (cache && checkedAt && +now - +new Date(checkedAt) <= CACHE_MAX_MS) return cache;
  return { valid: true, status: "unknown", expires_at: null, message: "Central indisponível" };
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

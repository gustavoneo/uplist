const KEY = "uplist-referral";
/** Normalizes a ?ref= code; only short alphanumeric codes are accepted. */
export const normalizeReferral = (raw: unknown) => {
  const v = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return /^[a-z0-9]{4,40}$/.test(v) ? v : "";
};
export const referralUrl = (origin: string, code: string) => `${origin}/auth?ref=${encodeURIComponent(code)}`;
export const saveReferral = (code: string) => { try { if (code) localStorage.setItem(KEY, code); } catch { /* optional */ } };
export const readReferral = () => { try { return normalizeReferral(localStorage.getItem(KEY)); } catch { return ""; } };
export const clearReferral = () => { try { localStorage.removeItem(KEY); } catch { /* optional */ } };

/** Called only from browser entry handlers, before authentication/entitlement reads. */
export function captureReferral(search: string) {
  const code = normalizeReferral(new URLSearchParams(search).get("ref"));
  if (code) saveReferral(code);
  return code;
}

/** Transport failures retain the code and stop entry; a completed RPC is authoritative. */
export async function claimStoredReferral(claim: (input: { data: { code: string } }) => Promise<{ linked: boolean }>, urlCode = "") {
  const code = normalizeReferral(urlCode) || readReferral();
  if (!code) return;
  await claim({ data: { code } });
  // False means the server rejected the link (invalid code or ineligible existing account).
  // Never clear a newer link captured while this request was in flight.
  if (readReferral() === code) clearReferral();
}

/** Keep the referral on public callbacks, including email confirmation on another device. */
export function referralReturnUrl(origin: string, code: string) {
  const normalized = normalizeReferral(code);
  return normalized ? `${origin}/?ref=${encodeURIComponent(normalized)}` : origin;
}

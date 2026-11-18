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

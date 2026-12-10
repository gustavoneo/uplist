// Sigma panels behind Cloudflare Turnstile reject logins from the user's browser (HTTP 422).
// The login goes through the Owner's relay PC (residential IP + real browser); later calls stay direct.
export const SIGMA_RELAY_URL = "https://sigma.uplist.site";
// Not a security boundary: it ships in the browser bundle and only filters casual traffic to the relay.
export const SIGMA_RELAY_SECRET = "uplist-sigma-secret-2026";

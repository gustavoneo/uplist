import { z } from "zod";

/** Body the VPS renewer sends; the token itself is only ever accepted, never echoed back. */
export const renewalPushSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }).strict(),
  z.object({ action: z.literal("token"), token: z.string().trim().min(20).max(4000).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/) }).strict(),
  z.object({ action: z.literal("failure"), reason: z.string().trim().min(1).max(300) }).strict(),
]);
export type RenewalPush = z.infer<typeof renewalPushSchema>;

/** Reads only the iat/exp dates of a supplier JWT (signature is checked by the supplier itself). */
export function jwtDates(token: string): { issuedAt: number; expiresAt: number } | null {
  const part = token.replace(/^Bearer\s+/i, "").split(".")[1];
  if (!part) return null;
  try {
    const json: unknown = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")));
    const parsed = z.object({ exp: z.number().int().positive(), iat: z.number().int().positive() }).safeParse(json);
    return parsed.success ? { issuedAt: parsed.data.iat * 1000, expiresAt: parsed.data.exp * 1000 } : null;
  } catch { return null; }
}

/** A renewed token must be fresh, still valid for at least a day and not claim an implausible lifetime. */
export function renewalTokenProblem(token: string, now = Date.now()): string | null {
  const dates = jwtDates(token);
  if (!dates) return "token_invalido";
  if (dates.expiresAt - now < 24 * 3600_000) return "token_vence_logo";
  if (dates.issuedAt > now + 5 * 60_000 || now - dates.issuedAt > 24 * 3600_000) return "token_antigo";
  if (dates.expiresAt - dates.issuedAt > 31 * 24 * 3600_000) return "validade_invalida";
  return null;
}

/** Constant-time comparison of the shared renewal secret, without leaking its length through early exits. */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!expected || expected.length < 32 || !given) return false;
  const enc = new TextEncoder();
  const a = enc.encode(given.replace(/^Bearer\s+/i, "")), b = enc.encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Human message for each failure code the VPS can report. */
export function renewalFailureText(reason: string) {
  const known: Record<string, string> = {
    turnstile: "A verificação da Cloudflare pediu interação manual.",
    login: "O login do Gerencia Clientes foi recusado (confira usuário e senha na VPS).",
    sem_token: "O login entrou, mas nenhum token foi capturado.",
    uplist: "O UpLIST recusou o token enviado.",
  };
  return known[reason] ?? reason.slice(0, 300);
}

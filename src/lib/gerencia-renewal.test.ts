import { describe, expect, it } from "vitest";
import { jwtDates, renewalPushSchema, renewalTokenProblem, secretMatches } from "./gerencia-renewal";

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (iat: number, exp: number) => `${b64({ alg: "HS256" })}.${b64({ id: 1, iat, exp })}.sig_part`;
const now = Date.UTC(2026, 11, 28, 10, 40) ;
const sec = Math.floor(now / 1000);

describe("renewed supplier token", () => {
  it("reads the 7-day validity of a supplier token", () => {
    expect(jwtDates(jwt(sec, sec + 7 * 86400))).toEqual({ issuedAt: sec * 1000, expiresAt: (sec + 7 * 86400) * 1000 });
  });
  it("accepts a freshly issued 7-day token", () => {
    expect(renewalTokenProblem(jwt(sec, sec + 7 * 86400), now)).toBeNull();
  });
  it("rejects a token that expires within a day", () => {
    expect(renewalTokenProblem(jwt(sec - 6.5 * 86400, sec + 0.5 * 86400), now)).toBe("token_vence_logo");
  });
  it("rejects an old token replayed as a renewal", () => {
    expect(renewalTokenProblem(jwt(sec - 2 * 86400, sec + 5 * 86400), now)).toBe("token_antigo");
  });
  it("rejects text that is not a token", () => {
    expect(renewalTokenProblem("not-a-token", now)).toBe("token_invalido");
    expect(renewalPushSchema.safeParse({ action: "token", token: "abc def" }).success).toBe(false);
  });
});

describe("renewal secret", () => {
  const secret = "s".repeat(40);
  it("accepts only the exact shared secret", () => {
    expect(secretMatches(`Bearer ${secret}`, secret)).toBe(true);
    expect(secretMatches(`Bearer ${secret}x`, secret)).toBe(false);
    expect(secretMatches(null, secret)).toBe(false);
  });
  it("stays closed when the secret is missing or too short", () => {
    expect(secretMatches("Bearer short", "short")).toBe(false);
    expect(secretMatches("Bearer x", undefined)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { offlineFallback, warningText, licenseWarning, parseCentralLicense, LICENSE_POLL_MS, bannerDismissValue, isBannerDismissed, localDateKey } from "./license";

const now = new Date("2026-11-06T12:00:00Z");
const blocked = { valid: false, status: "expired", expires_at: null, message: "x" };

describe("progressive Central warnings", () => {
  const active = { ...blocked, valid: true, reminder: "Renove sua licença" };
  it.each([[3, "early"], [2, "soon"], [1, "tomorrow"], [0, "due"]] as const)("selects urgency for %i days", (days, tone) => {
    expect(licenseWarning({ ...active, days_until_due: days })?.tone).toBe(tone);
  });
  it("always uses early urgency for AVISO DE TESTE", () => {
    expect(licenseWarning({ ...active, reminder: "AVISO DE TESTE: vence hoje", days_until_due: 0 })).toEqual({ message: "AVISO DE TESTE: vence hoje", test: true, tone: "early" });
  });
  it.each([null, "", "   "])("hides an empty reminder even with 0 days due", (reminder) => {
    expect(licenseWarning({ ...active, reminder, days_until_due: 0 })).toBeNull();
  });
  it("suspends when allowed is false even if valid is true", () => {
    const result = parseCentralLicense({ ...active, allowed: false, days_until_due: 1 });
    expect(result.valid).toBe(false);
    expect(licenseWarning(result)).toBeNull();
  });
  it("suspends when valid is false", () => {
    expect(licenseWarning({ ...active, valid: false, allowed: true })).toBeNull();
  });
  it("keeps due days and payment URL from the latest Central response", () => {
    expect(parseCentralLicense({ ...active, days_until_due: 2, renew_url: "https://painel.forgent.pro/renovar" })).toMatchObject({ days_until_due: 2, renew_url: "https://painel.forgent.pro/renovar" });
  });
  it("rechecks every minute", () => {
    expect(LICENSE_POLL_MS).toBe(60_000);
  });
});

describe("licença Forgent", () => {
  it("usa o último resultado salvo por até 24h se a Central cair", () => {
    expect(offlineFallback(blocked, "2026-11-05T13:00:00Z", now).valid).toBe(false);
  });
  it("nunca bloqueia por erro de conexão com cache vencido", () => {
    expect(offlineFallback(blocked, "2026-11-05T11:00:00Z", now).valid).toBe(true);
  });
  it("mostra aviso com 3 dias ou menos", () => {
    expect(warningText({ valid: true, expires_at: "2026-11-09T12:00:00Z", trial: false }, now)).toBe("Seu acesso vence em 3 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-08T12:00:00Z", trial: true }, now)).toBe("Seu teste grátis termina em 2 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-10T13:00:00Z", trial: false }, now)).toBeNull();
  });
});

describe("fechamento da faixa de aviso", () => {
  const day = new Date("2026-11-12T08:00:00");
  it("guarda a data de hoje com os dias restantes", () => {
    expect(bannerDismissValue(3, day)).toBe("2026-11-12|3");
    expect(localDateKey(day)).toBe("2026-11-12");
  });
  it("permanece fechada no mesmo dia com a mesma contagem", () => {
    expect(isBannerDismissed("2026-11-12|3", 3, day)).toBe(true);
  });
  it("reaparece no dia seguinte", () => {
    expect(isBannerDismissed("2026-11-12|3", 2, new Date("2026-11-13T08:00:00"))).toBe(false);
  });
  it("reaparece quando a contagem de dias muda no mesmo dia", () => {
    expect(isBannerDismissed("2026-11-12|3", 2, day)).toBe(false);
  });
  it("nunca fica fechada sem valor salvo", () => {
    expect(isBannerDismissed(null, 3, day)).toBe(false);
  });
});

import { capTrial } from "./license";
describe("teste grátis de 3 dias", () => {
  const r = { valid: true, status: "active", expires_at: "2026-11-10T02:59:59Z", message: "" };
  it("mostra 3 dias, não 4", () => {
    const c = capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-06T21:52:00Z"));
    expect(c.expires_at).toBe("2026-11-09T21:51:55.000Z");
    expect(warningText({ ...c, trial: true }, new Date("2026-11-06T21:52:00Z"))).toBe("Seu teste grátis termina em 3 dia(s)");
  });
  it("bloqueia após 72h", () => {
    expect(capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-09T22:00:00Z")).valid).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { subscriptionDetails, type LicenseState } from "./license";
import { offlineFallback, warningText, licenseWarning, parseCentralLicense, LICENSE_POLL_MS, bannerDismissValue, isBannerDismissed, localDateKey } from "./license";

const now = new Date("2026-11-06T12:00:00Z");
const blocked = { valid: false, status: "expired", expires_at: null, message: "x" };

describe("Central renewal switch", () => {
  it.each([undefined, true, null])("defaults %s to enabled", (renewals_enabled) => {
    expect(parseCentralLicense({ valid: true, renewals_enabled }).renewals_enabled).toBe(true);
  });
  it("blocks only renewal while retaining active access and dates", () => {
    const result = parseCentralLicense({ valid: true, renewals_enabled: false, expires_at: "2027-01-01", reminder: "Renove", renew_url: "https://painel.forgent.pro/assinatura/a" });
    expect(result).toMatchObject({ valid: true, renewals_enabled: false, expires_at: "2027-01-01" });
    expect(licenseWarning(result)).toBeNull();
    expect(subscriptionDetails({ ...result, token: null, offline: false, trial: false }).renewalUrl).toBeNull();
  });
  it("does not re-enable a known block when the access cache gets old", () => {
    expect(offlineFallback({ ...blocked, renewals_enabled: false }, "2026-01-01", now)).toMatchObject({ valid: true, renewals_enabled: false });
  });
  it("restores renewal links when the next Central result enables renewals", () => {
    const result = parseCentralLicense({ valid: true, renewals_enabled: true, renew_url: "https://painel.forgent.pro/assinatura/a" });
    expect(subscriptionDetails({ ...result, token: null, offline: false, trial: false }).renewalUrl).toBe("https://painel.forgent.pro/assinatura/a");
  });
});

describe("subscription presentation", () => {
  const license: LicenseState = { valid: true, status: "active", expires_at: null, message: "", token: null, trial: false, offline: false };
  it.each(["UpLIST Vitalício", "Plano vitalicio"])("recognizes the explicit lifetime plan %s", (plan_name) => {
    expect(subscriptionDetails({ ...license, plan_name }, now).lifetime).toBe(true);
  });
  it("recognizes Central's lifetime expiry for the Master plan", () => {
    expect(subscriptionDetails({ ...license, plan_name: "UpLIST Master", expires_at: "2099-12-31T23:59:59Z", days_until_due: 9999 }, now).lifetime).toBe(true);
  });
  it("does not interpret a missing payment link or an ordinary subscription as lifetime", () => {
    expect(subscriptionDetails({ ...license, renew_url: null }, now).lifetime).toBe(false);
    expect(subscriptionDetails({ ...license, plan_name: "UpLIST Pro", paid_until: "2026-11-24T12:00:00Z" }, now).lifetime).toBe(false);
  });
  it.each([{ trial: true }, { valid: false }, { allowed: false }, { status: "expired" }, { status: "pending" }])("does not label trials or denied/pending access lifetime: %j", (override) => {
    expect(subscriptionDetails({ ...license, plan_name: "Plano Vitalício", ...override }, now).lifetime).toBe(false);
  });
  it("retains Central plan, payment date and renewal link", () => {
    expect(parseCentralLicense({ valid: true, plan_name: "UpLIST Pro", paid_until: "2026-11-24T12:00:00Z", renew_url: "https://painel.forgent.pro/assinatura/account" })).toMatchObject({ plan_name: "UpLIST Pro", paid_until: "2026-11-24T12:00:00Z", expires_at: "2026-11-24T12:00:00Z", renew_url: "https://painel.forgent.pro/assinatura/account" });
  });
  it("keeps 18 remaining days neutral", () => {
    expect(subscriptionDetails({ ...license, days_until_due: 18 }, now)).toMatchObject({ days: 18, tone: "normal" });
  });
  it.each([1, 2, 3])("warns at %i days", (days) => {
    expect(subscriptionDetails({ ...license, days_until_due: days }, now).tone).toBe("warning");
  });
  it.each([0, -1])("marks %i days expired", (days) => {
    expect(subscriptionDetails({ ...license, days_until_due: days }, now).tone).toBe("expired");
  });
  it.each([4, 5, 6])("keeps the unspecified %i-day range neutral", (days) => {
    expect(subscriptionDetails({ ...license, days_until_due: days }, now).tone).toBe("normal");
  });
  it("uses paid_until for paid accounts", () => {
    expect(subscriptionDetails({ ...license, paid_until: "2026-11-24T12:00:00Z", expires_at: "2026-11-07T12:00:00Z" }, now)).toMatchObject({ days: 18, date: "2026-11-24T12:00:00Z" });
  });
  it("retains expired and pending Central statuses", () => {
    expect(subscriptionDetails({ ...license, status: "expired", days_until_due: 18 }, now).tone).toBe("expired");
    expect(subscriptionDetails({ ...license, status: "pending", days_until_due: 18 }, now).tone).toBe("pending");
  });
  it("opens the exact Central account link without substituting the license token", () => {
    expect(subscriptionDetails({ ...license, token: "different", renew_url: "https://painel.forgent.pro/assinatura/account" }, now).renewalUrl).toBe("https://painel.forgent.pro/assinatura/account");
    expect(subscriptionDetails(license, now).renewalUrl).toBeNull();
  });
  it.each(["javascript:alert(1)", "https://other.example/assinatura/account", "https://painel.forgent.pro.other.example/", "http://painel.forgent.pro/assinatura/account"])("rejects unsafe renewal destination %s", (renew_url) => {
    expect(subscriptionDetails({ ...license, renew_url }, now).renewalUrl).toBeNull();
  });
});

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

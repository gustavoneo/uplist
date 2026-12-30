import { describe, expect, it } from "vitest";
import {
  subscriptionDetails,
  type LicenseState,
  warningText,
  licenseWarning,
  LICENSE_POLL_MS,
  bannerDismissValue,
  isBannerDismissed,
  localDateKey,
  capTrial,
} from "./license";
import { PLANS, planFor, SELF_SERVICE_PLANS } from "./license-plans";

const now = new Date("2026-11-06T12:00:00Z");
const blocked = { valid: false, status: "expired", expires_at: null, message: "x" };

describe("local plan catalog", () => {
  it("defines Start, Pro, Master as self-service and keeps Colaborador admin-only", () => {
    expect(SELF_SERVICE_PLANS.map((p) => p.id)).toEqual(["start", "pro", "master"]);
    expect(PLANS.start.priceCents).toBe(2990);
    expect(PLANS.start.macs).toBe(50);
    expect(PLANS.pro.priceCents).toBe(5990);
    expect(PLANS.pro.macs).toBe(300);
    expect(PLANS.master.priceCents).toBe(9990);
    expect(PLANS.master.macs).toBe(Infinity);
    expect(PLANS.colaborador.priceCents).toBe(990);
    expect(PLANS.colaborador.macs).toBe(Infinity);
    expect(PLANS.colaborador.adminOnly).toBe(true);
    expect(planFor("UpLIST Colaborador", false).id).toBe("colaborador");
  });
});

describe("subscription presentation", () => {
  const license: LicenseState = { valid: true, status: "active", expires_at: null, message: "", token: null, trial: false, offline: false };

  it.each(["UpLIST Vitalício", "Plano vitalicio"])("recognizes explicit lifetime plan %s", (plan_name) => {
    expect(subscriptionDetails({ ...license, plan_name }, now).lifetime).toBe(true);
  });

  it("recognizes 2099 lifetime expiry sentinel", () => {
    expect(subscriptionDetails({ ...license, plan_name: "UpLIST Master", expires_at: "2099-12-31T23:59:59Z", days_until_due: 9999 }, now).lifetime).toBe(true);
  });

  it("does not label ordinary subscriptions or denied/trial access as lifetime", () => {
    expect(subscriptionDetails({ ...license, plan_name: "UpLIST Pro", paid_until: "2026-11-24T12:00:00Z" }, now).lifetime).toBe(false);
    expect(subscriptionDetails({ ...license, plan_name: "Plano Vitalício", trial: true }, now).lifetime).toBe(false);
    expect(subscriptionDetails({ ...license, plan_name: "Plano Vitalício", status: "blocked" }, now).lifetime).toBe(false);
  });

  it("never produces external renewal URLs", () => {
    expect(subscriptionDetails({ ...license, renew_url: "https://example.test/assinatura" }, now).renewalUrl).toBeNull();
  });

  it("classifies days remaining tones", () => {
    expect(subscriptionDetails({ ...license, days_until_due: 18 }, now)).toMatchObject({ days: 18, tone: "normal" });
    expect(subscriptionDetails({ ...license, days_until_due: 3 }, now).tone).toBe("warning");
    expect(subscriptionDetails({ ...license, days_until_due: 0 }, now).tone).toBe("expired");
    expect(subscriptionDetails({ ...license, status: "blocked", days_until_due: 18 }, now).tone).toBe("expired");
    expect(subscriptionDetails({ ...license, status: "pending", days_until_due: 18 }, now).tone).toBe("pending");
  });

  it("uses paid_until for paid accounts", () => {
    expect(subscriptionDetails({ ...license, paid_until: "2026-11-24T12:00:00Z", expires_at: "2026-11-07T12:00:00Z" }, now)).toMatchObject({ days: 18, date: "2026-11-24T12:00:00Z" });
  });
});

describe("progressive warnings", () => {
  const active = { ...blocked, valid: true, reminder: "Renove sua licença" };
  it.each([[3, "early"], [2, "soon"], [1, "tomorrow"], [0, "due"]] as const)("selects urgency for %i days", (days, tone) => {
    expect(licenseWarning({ ...active, days_until_due: days })?.tone).toBe(tone);
  });
  it("hides warning when renewals are disabled", () => {
    expect(licenseWarning({ ...active, renewals_enabled: false, days_until_due: 1 })).toBeNull();
  });
  it("hides warning when access is invalid or disallowed", () => {
    expect(licenseWarning({ ...active, valid: false })).toBeNull();
    expect(licenseWarning({ ...active, allowed: false })).toBeNull();
  });
  it("rechecks every minute", () => {
    expect(LICENSE_POLL_MS).toBe(60_000);
  });
});

describe("warning text and banner dismiss", () => {
  const day = new Date("2026-11-12T08:00:00");
  it("shows warning at 3 days or fewer", () => {
    expect(warningText({ valid: true, expires_at: "2026-11-09T12:00:00Z", trial: false }, now)).toBe("Seu acesso vence em 3 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-08T12:00:00Z", trial: true }, now)).toBe("Seu teste grátis termina em 2 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-10T13:00:00Z", trial: false }, now)).toBeNull();
  });
  it("dismisses only for the same day and remaining count", () => {
    expect(bannerDismissValue(3, day)).toBe("2026-11-12|3");
    expect(localDateKey(day)).toBe("2026-11-12");
    expect(isBannerDismissed("2026-11-12|3", 3, day)).toBe(true);
    expect(isBannerDismissed("2026-11-12|3", 2, day)).toBe(false);
    expect(isBannerDismissed(null, 3, day)).toBe(false);
  });
});

describe("teste grátis de 3 dias", () => {
  const r = { valid: true, status: "active", expires_at: "2026-11-10T02:59:59Z", message: "" };
  it("caps free trial to 72 hours", () => {
    const c = capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-06T21:52:00Z"));
    expect(c.expires_at).toBe("2026-11-09T21:51:55.000Z");
  });
  it("blocks after 72h", () => {
    expect(capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-09T22:00:00Z")).valid).toBe(false);
  });
});

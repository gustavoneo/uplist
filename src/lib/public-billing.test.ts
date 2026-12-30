import { afterEach, describe, expect, it } from "vitest";
import {
  calculateRenewalExpiry,
  computeBillingVisualStatus,
  publicSubscriptionPath,
  publicSubscriptionUrl,
  resolvePublicPlanOptions,
  validatePublicCheckoutSelection,
} from "./public-billing";
import {
  DEFAULT_FASTDEPIX_BASE_URL,
  resolveFastDePixBaseUrl,
  resolveWebhookNotificationUrl,
  verifyFastDePixCallbackRequest,
} from "./fastdepix.server";

describe("calculateRenewalExpiry (cálculo de vencimento na renovação)", () => {
  const now = new Date("2027-01-10T15:00:00.000Z");

  it("estende +30 dias a partir do vencimento atual quando renova em dia", () => {
    const currentExpiry = "2027-01-20T15:00:00.000Z";
    const result = calculateRenewalExpiry(currentExpiry, now, 30);

    expect(result.periodStart).toBe("2027-01-20T15:00:00.000Z");
    expect(result.periodEnd).toBe("2027-02-19T15:00:00.000Z");
  });

  it("calcula +30 dias a partir de agora quando a assinatura já venceu", () => {
    const overdueExpiry = "2026-12-25T15:00:00.000Z";
    const result = calculateRenewalExpiry(overdueExpiry, now, 30);

    expect(result.periodStart).toBe("2027-01-10T15:00:00.000Z");
    expect(result.periodEnd).toBe("2027-02-09T15:00:00.000Z");
  });

  it("calcula +30 dias a partir de agora quando não há vencimento anterior", () => {
    const result = calculateRenewalExpiry(null, now, 30);

    expect(result.periodStart).toBe("2027-01-10T15:00:00.000Z");
    expect(result.periodEnd).toBe("2027-02-09T15:00:00.000Z");
  });
});

describe("resolvePublicPlanOptions (preservação do Colaborador sem expor a outros)", () => {
  it("nunca exibe UpLIST Colaborador para clientes em Start, Pro, Master ou Trial", () => {
    for (const planId of ["start", "pro", "master", "trial"] as const) {
      const options = resolvePublicPlanOptions(planId);
      expect(options.map((p) => p.id)).toEqual(["start", "pro", "master"]);
      expect(options.some((p) => p.id === "colaborador")).toBe(false);
    }
  });

  it("exibe e preserva o valor de R$ 9,90 do Colaborador apenas para quem já está nesse plano", () => {
    const options = resolvePublicPlanOptions("colaborador", 990);
    expect(options.map((p) => p.id)).toEqual(["colaborador", "start", "pro", "master"]);
    expect(options[0]).toMatchObject({
      id: "colaborador",
      name: "UpLIST Colaborador",
      priceCents: 990,
      adminOnly: true,
    });
  });
});

describe("validatePublicCheckoutSelection (regras de preço, troca e bloqueio)", () => {
  it("rejeita tentativa de trocar para o plano exclusivo Colaborador por outro cliente", () => {
    expect(() =>
      validatePublicCheckoutSelection({
        currentPlanId: "start",
        currentAmountCents: 2990,
        selectedPlanId: "colaborador",
        globalRenewalsEnabled: true,
        clientRenewalsEnabled: true,
        status: "active",
      }),
    ).toThrow("Plano exclusivo do administrador.");
  });

  it("preserva Colaborador (R$ 9,90) para assinante que já possui o plano", () => {
    const selection = validatePublicCheckoutSelection({
      currentPlanId: "colaborador",
      currentAmountCents: 990,
      selectedPlanId: "colaborador",
      globalRenewalsEnabled: true,
      clientRenewalsEnabled: true,
      status: "active",
    });

    expect(selection).toEqual({
      planId: "colaborador",
      planName: "UpLIST Colaborador",
      amountCents: 990,
      isPlanSwitch: false,
    });
  });

  it("usa o valor oficial do catálogo ao trocar de plano e sinaliza isPlanSwitch", () => {
    const selection = validatePublicCheckoutSelection({
      currentPlanId: "start",
      currentAmountCents: 2990,
      selectedPlanId: "pro",
      globalRenewalsEnabled: true,
      clientRenewalsEnabled: true,
      status: "active",
    });

    expect(selection).toEqual({
      planId: "pro",
      planName: "UpLIST Pro",
      amountCents: 5990,
      isPlanSwitch: true,
    });
  });

  it("bloqueia renovação quando a chave geral do sistema está desligada", () => {
    expect(() =>
      validatePublicCheckoutSelection({
        currentPlanId: "pro",
        currentAmountCents: 5990,
        selectedPlanId: "pro",
        globalRenewalsEnabled: false,
        clientRenewalsEnabled: true,
        status: "active",
      }),
    ).toThrow("A renovação foi desativada pelo administrador.");
  });

  it("bloqueia renovação quando a chave individual da assinatura está desligada", () => {
    expect(() =>
      validatePublicCheckoutSelection({
        currentPlanId: "pro",
        currentAmountCents: 5990,
        selectedPlanId: "pro",
        globalRenewalsEnabled: true,
        clientRenewalsEnabled: false,
        status: "active",
      }),
    ).toThrow("A renovação foi desativada pelo administrador.");
  });

  it("bloqueia renovação para assinatura cancelada, mas permite reativar suspensa/vencida", () => {
    expect(() =>
      validatePublicCheckoutSelection({
        currentPlanId: "start",
        currentAmountCents: 2990,
        selectedPlanId: "start",
        globalRenewalsEnabled: true,
        clientRenewalsEnabled: true,
        status: "cancelled",
      }),
    ).toThrow("Esta assinatura está cancelada");

    const reactivate = validatePublicCheckoutSelection({
      currentPlanId: "start",
      currentAmountCents: 2990,
      selectedPlanId: "start",
      globalRenewalsEnabled: true,
      clientRenewalsEnabled: true,
      status: "blocked",
    });
    expect(reactivate.amountCents).toBe(2990);
  });
});

describe("computeBillingVisualStatus e publicSubscriptionPath", () => {
  const now = new Date("2027-01-10T15:00:00.000Z");

  it("classifica 3..0 dias como aviso amarelo e vencida/suspensa como vermelho", () => {
    const soon = computeBillingVisualStatus(
      { status: "active", expiresAt: "2027-01-12T15:00:00.000Z", planName: "UpLIST Pro" },
      now,
    );
    expect(soon.visualStatus).toBe("proxima");
    expect(soon.tone).toBe("warning");
    expect(soon.bannerTone).toBe("warning");

    const overdue = computeBillingVisualStatus(
      { status: "active", expiresAt: "2027-01-08T15:00:00.000Z", planName: "UpLIST Pro" },
      now,
    );
    expect(overdue.visualStatus).toBe("vencida");
    expect(overdue.tone).toBe("danger");
    expect(overdue.bannerTone).toBe("danger");

    const suspended = computeBillingVisualStatus(
      { status: "blocked", expiresAt: "2027-01-08T15:00:00.000Z", planName: "UpLIST Pro" },
      now,
    );
    expect(suspended.visualStatus).toBe("suspensa");
    expect(suspended.tone).toBe("danger");
  });

  it("reconhece 31/12/2099 BRT (2100-01-01T02:59:59Z) como acesso vitalício", () => {
    const lifetime = computeBillingVisualStatus(
      { status: "active", expiresAt: "2100-01-01T02:59:59.000Z", planName: "UpLIST Master" },
      now,
    );
    expect(lifetime.isLifetime).toBe(true);
    expect(lifetime.daysLabel).toBe("Acesso vitalício");
  });

  it("monta caminho e URL pública padrão a partir de https://uplist.site", () => {
    expect(publicSubscriptionPath("abc123token")).toBe("/assinatura/abc123token");
    expect(publicSubscriptionUrl("abc123token")).toBe("https://uplist.site/assinatura/abc123token");
    expect(publicSubscriptionPath("  ")).toBeNull();
    expect(publicSubscriptionPath(null)).toBeNull();
    expect(publicSubscriptionUrl(null)).toBeNull();
  });
});

describe("resolveFastDePixBaseUrl (proteção contra FASTDEPIX_API_URL incorreta)", () => {
  it("usa o endpoint oficial quando vazio ou quando aponta para uplist.site/docs.php/raiz", () => {
    expect(resolveFastDePixBaseUrl(undefined)).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://uplist.site")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://uplist.site/api/v1")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://fastdepix.space")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://fastdepix.space/api")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://fastdepix.space/api/docs.php")).toBe(DEFAULT_FASTDEPIX_BASE_URL);
    expect(resolveFastDePixBaseUrl("https://fastdepix.space/api/v1/")).toBe("https://fastdepix.space/api/v1");
  });
});

describe("FastDePix webhook HMAC callback verification", () => {
  const origAppUrl = process.env["APP_URL"];
  const origPublicUrl = process.env["PUBLIC_APP_URL"];
  const origSecret = process.env["FASTDEPIX_CALLBACK_SECRET"];

  afterEach(() => {
    if (origAppUrl === undefined) delete process.env["APP_URL"];
    else process.env["APP_URL"] = origAppUrl;
    if (origPublicUrl === undefined) delete process.env["PUBLIC_APP_URL"];
    else process.env["PUBLIC_APP_URL"] = origPublicUrl;
    if (origSecret === undefined) delete process.env["FASTDEPIX_CALLBACK_SECRET"];
    else process.env["FASTDEPIX_CALLBACK_SECRET"] = origSecret;
  });

  it("usa https://uplist.site por padrão e gera URL assinada com HMAC", () => {
    delete process.env["APP_URL"];
    delete process.env["PUBLIC_APP_URL"];
    process.env["FASTDEPIX_CALLBACK_SECRET"] = "test-secret-key-123456";

    const signedUrl = resolveWebhookNotificationUrl("order-uuid-999");
    expect(signedUrl).toContain("https://uplist.site/api/public/fastdepix?order=order-uuid-999&sig=");

    const parsed = new URL(signedUrl!);
    expect(verifyFastDePixCallbackRequest(parsed, "{}", null)).toBe(true);

    const tamperedOrder = new URL(signedUrl!);
    tamperedOrder.searchParams.set("order", "order-uuid-other");
    expect(verifyFastDePixCallbackRequest(tamperedOrder, "{}", null)).toBe(false);

    const tamperedSig = new URL(signedUrl!);
    tamperedSig.searchParams.set("sig", "deadbeef");
    expect(verifyFastDePixCallbackRequest(tamperedSig, "{}", null)).toBe(false);
  });
});

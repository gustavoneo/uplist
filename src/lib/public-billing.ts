import { formatBrl, isSelfServicePlanId, PLANS, SELF_SERVICE_PLANS, type PaidPlanId, type PlanId } from "./license-plans";
import { brtDateKey, daysUntilDueBrt } from "./whatsapp-billing";

const DAY_MS = 86_400_000;

export type PublicVisualStatus = "ativa" | "proxima" | "vencida" | "suspensa" | "cancelada";

export interface PublicPlanOption {
  id: PaidPlanId;
  name: string;
  label: string;
  priceCents: number;
  priceFormatted: string;
  highlights: string[];
  adminOnly?: boolean;
}

export const PUBLIC_PLAN_HIGHLIGHTS: Record<PaidPlanId, string[]> = {
  start: [
    "Até 50 aparelhos cadastrados",
    "Troca de DNS em massa para até 50 TVs",
    "Clientes e DNS próprias ilimitados",
  ],
  pro: [
    "Até 300 aparelhos cadastrados",
    "Troca de DNS em massa para até 300 TVs",
    "Suporte prioritário",
  ],
  master: [
    "Aparelhos e troca de DNS ilimitados",
    "Todos os recursos do UpList liberados",
    "Ideal para operações de alto volume",
  ],
  colaborador: [
    "Acesso ilimitado ao UpList",
    "Condição especial atribuída pelo administrador",
  ],
};

/**
 * Computes the next expiration timestamp when a renewal is confirmed:
 * - If the current expiration is still in the future, adds `days` from current expiration.
 * - If expired or missing, adds `days` from `now`.
 */
export function calculateRenewalExpiry(
  currentExpiresAtIso: string | null | undefined,
  now = new Date(),
  days = 30,
): { periodStart: string; periodEnd: string } {
  const nowMs = now.getTime();
  const currentMs = currentExpiresAtIso ? Date.parse(currentExpiresAtIso) : NaN;
  const baseMs = Number.isFinite(currentMs) && currentMs > nowMs ? currentMs : nowMs;
  const endMs = baseMs + Math.max(1, Math.trunc(days)) * DAY_MS;
  return {
    periodStart: new Date(baseMs).toISOString(),
    periodEnd: new Date(endMs).toISOString(),
  };
}

/**
 * Builds the list of plans visible on the public checkout page.
 * UpLIST Colaborador (R$ 9,90) is NEVER exposed to other clients;
 * it appears ONLY when the subscription is already on `colaborador`, preserving its value.
 */
export function resolvePublicPlanOptions(
  currentPlanId: PlanId | null | undefined,
  currentAmountCents?: number | null,
): PublicPlanOption[] {
  const options: PublicPlanOption[] = [];

  if (currentPlanId === "colaborador") {
    const cents = typeof currentAmountCents === "number" && currentAmountCents >= 400
      ? currentAmountCents
      : PLANS.colaborador.priceCents;
    options.push({
      id: "colaborador",
      name: PLANS.colaborador.fullName,
      label: PLANS.colaborador.label,
      priceCents: cents,
      priceFormatted: formatBrl(cents),
      highlights: PUBLIC_PLAN_HIGHLIGHTS.colaborador,
      adminOnly: true,
    });
  }

  for (const plan of SELF_SERVICE_PLANS) {
    const id = plan.id as PaidPlanId;
    const cents = currentPlanId === id && typeof currentAmountCents === "number" && currentAmountCents >= 400
      ? currentAmountCents
      : plan.priceCents;
    options.push({
      id,
      name: plan.fullName,
      label: plan.label,
      priceCents: cents,
      priceFormatted: formatBrl(cents),
      highlights: PUBLIC_PLAN_HIGHLIGHTS[id],
    });
  }

  return options;
}

export interface ValidatedCheckoutSelection {
  planId: PaidPlanId;
  planName: string;
  amountCents: number;
  isPlanSwitch: boolean;
}

/**
 * Server-authoritative validation for public Pix renewal/plan selection.
 * Never trusts client-supplied prices or admin-only plan switches.
 */
export function validatePublicCheckoutSelection(input: {
  currentPlanId: PlanId;
  currentAmountCents: number;
  selectedPlanId?: string | null;
  globalRenewalsEnabled: boolean;
  clientRenewalsEnabled: boolean;
  status: string;
}): ValidatedCheckoutSelection {
  if (!input.globalRenewalsEnabled || !input.clientRenewalsEnabled) {
    throw new Error("A renovação foi desativada pelo administrador.");
  }
  if (input.status === "cancelled") {
    throw new Error("Esta assinatura está cancelada e não pode ser renovada online.");
  }

  const requestedRaw = (input.selectedPlanId ?? "").trim().toLowerCase();
  const fallbackCurrent: PaidPlanId =
    input.currentPlanId === "colaborador"
      ? "colaborador"
      : isSelfServicePlanId(input.currentPlanId)
        ? input.currentPlanId
        : "start";

  const targetRaw = requestedRaw || fallbackCurrent;

  if (targetRaw === "colaborador") {
    if (input.currentPlanId !== "colaborador") {
      throw new Error("Plano exclusivo do administrador.");
    }
    const preserved = input.currentAmountCents >= 400 ? input.currentAmountCents : PLANS.colaborador.priceCents;
    return {
      planId: "colaborador",
      planName: PLANS.colaborador.fullName,
      amountCents: preserved,
      isPlanSwitch: false,
    };
  }

  if (!isSelfServicePlanId(targetRaw)) {
    throw new Error("Plano selecionado inválido.");
  }

  const plan = PLANS[targetRaw];
  const keepingCurrent = input.currentPlanId === targetRaw;
  const amountCents = keepingCurrent && input.currentAmountCents >= 400
    ? input.currentAmountCents
    : plan.priceCents;

  return {
    planId: targetRaw,
    planName: plan.fullName,
    amountCents,
    isPlanSwitch: !keepingCurrent,
  };
}

export function computeBillingVisualStatus(
  sub: { status: string; expiresAt: string | null; planName?: string | null },
  now = new Date(),
): {
  visualStatus: PublicVisualStatus;
  statusLabel: string;
  tone: "normal" | "warning" | "danger";
  daysUntilDue: number | null;
  daysLabel: string;
  progressPercent: number;
  isLifetime: boolean;
  bannerTone: "warning" | "danger" | null;
  bannerText: string | null;
} {
  const normalizedName = (sub.planName ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const isLifetime =
    sub.status === "active" &&
    (/\bvitalicio\b/.test(normalizedName) || (sub.expiresAt ? new Date(sub.expiresAt).getUTCFullYear() === 2099 : false));

  if (sub.status === "cancelled") {
    return {
      visualStatus: "cancelada",
      statusLabel: "Cancelada",
      tone: "danger",
      daysUntilDue: null,
      daysLabel: "Assinatura cancelada",
      progressPercent: 100,
      isLifetime: false,
      bannerTone: "danger",
      bannerText: "Esta assinatura foi cancelada. Entre em contato com o administrador se precisar reativar.",
    };
  }

  if (sub.status === "blocked") {
    const days = daysUntilDueBrt(sub.expiresAt, now);
    return {
      visualStatus: "suspensa",
      statusLabel: "Suspensa",
      tone: "danger",
      daysUntilDue: days,
      daysLabel: days !== null && days < 0 ? `Vencida há ${Math.abs(days)} ${Math.abs(days) === 1 ? "dia" : "dias"}` : "Acesso suspenso",
      progressPercent: 100,
      isLifetime: false,
      bannerTone: "danger",
      bannerText: "Sua assinatura está suspensa. Faça o pagamento via Pix abaixo para reativar seu acesso imediatamente.",
    };
  }

  if (isLifetime) {
    return {
      visualStatus: "ativa",
      statusLabel: "Ativa",
      tone: "normal",
      daysUntilDue: null,
      daysLabel: "Acesso vitalício",
      progressPercent: 100,
      isLifetime: true,
      bannerTone: null,
      bannerText: null,
    };
  }

  const days = daysUntilDueBrt(sub.expiresAt, now);
  const expiredByDate = sub.expiresAt ? Date.parse(sub.expiresAt) <= now.getTime() : false;

  if (sub.status === "expired" || (days !== null && days < 0) || (expiredByDate && days !== 0)) {
    const overdue = days !== null ? Math.max(1, Math.abs(days)) : 1;
    return {
      visualStatus: "vencida",
      statusLabel: "Vencida",
      tone: "danger",
      daysUntilDue: days ?? -1,
      daysLabel: `Vencida há ${overdue} ${overdue === 1 ? "dia" : "dias"}`,
      progressPercent: 100,
      isLifetime: false,
      bannerTone: "danger",
      bannerText: `Sua assinatura venceu há ${overdue} ${overdue === 1 ? "dia" : "dias"}. Renove agora pelo Pix para liberar seu acesso na hora.`,
    };
  }

  if (days !== null && days <= 3) {
    const clampedRemaining = Math.max(0, Math.min(30, days));
    const elapsedPercent = Math.round(((30 - clampedRemaining) / 30) * 100);
    return {
      visualStatus: "proxima",
      statusLabel: "Próxima do vencimento",
      tone: "warning",
      daysUntilDue: days,
      daysLabel: days === 0 ? "Vence hoje" : days === 1 ? "Falta 1 dia" : `Faltam ${days} dias`,
      progressPercent: Math.max(10, Math.min(100, elapsedPercent)),
      isLifetime: false,
      bannerTone: "warning",
      bannerText:
        days === 0
          ? "Sua assinatura vence hoje! Renove via Pix agora para evitar interrupções."
          : days === 1
            ? "Falta apenas 1 dia para o vencimento da sua assinatura. Renove via Pix agora."
            : `Faltam ${days} dias para o vencimento da sua assinatura. Renove antecipadamente pelo Pix.`,
    };
  }

  const clampedRemaining = days !== null ? Math.max(0, Math.min(30, days)) : 30;
  const remainingPercent = Math.round((clampedRemaining / 30) * 100);
  return {
    visualStatus: "ativa",
    statusLabel: "Ativa",
    tone: "normal",
    daysUntilDue: days,
    daysLabel: days === null ? "Validade ativa" : `Faltam ${days} dias`,
    progressPercent: Math.max(8, Math.min(100, remainingPercent)),
    isLifetime: false,
    bannerTone: null,
    bannerText: null,
  };
}

export const PUBLIC_BILLING_ORIGIN = "https://uplist.site";

export function publicSubscriptionPath(token: string | null | undefined): string | null {
  const clean = token?.trim();
  if (!clean) return null;
  return `/assinatura/${encodeURIComponent(clean)}`;
}

export function publicSubscriptionUrl(
  token: string | null | undefined,
  origin: string = PUBLIC_BILLING_ORIGIN,
): string | null {
  const path = publicSubscriptionPath(token);
  if (!path) return null;
  const base = origin.trim().replace(/\/+$/, "") || PUBLIC_BILLING_ORIGIN;
  return `${base}${path}`;
}

export function formatBrtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ts));
}

export function formatBrtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

export function brtTodayIsoKey(now = new Date()): string {
  return brtDateKey(now);
}

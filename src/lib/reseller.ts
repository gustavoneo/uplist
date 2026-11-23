import { z } from "zod";

// Commercial plan names (not the MASTER reseller role).
export const RESELLER_PLANS = [
  { id: "start", label: "Start", credits: 1 },
  { id: "pro", label: "Pro", credits: 2 },
  { id: "master", label: "Master", credits: 3 },
] as const;
export type ResellerPlan = (typeof RESELLER_PLANS)[number]["id"];
export const planCredits = (plan: string) => RESELLER_PLANS.find((p) => p.id === plan)?.credits ?? 0;
export const planLabel = (plan: string) => RESELLER_PLANS.find((p) => p.id === plan)?.label ?? plan;

export type AccountStatus = "pending" | "trial" | "active" | "suspended" | "expired";
/** Referral trials are stored as pending + trial_until; show them as trial, then expired. */
export function displayAccount(a: { status: string; valid_until: string | null; trial_until?: string | null }, now = Date.now()) {
  if (a.status === "pending" && a.trial_until) return { status: Date.parse(a.trial_until) > now ? "trial" : "expired", validUntil: a.trial_until, trialOnly: true };
  return { status: a.status, validUntil: a.valid_until, trialOnly: false };
}
/** Active accounts past their validity are shown as expired. */
export function effectiveStatus(status: string, validUntil: string | null, now = Date.now()): AccountStatus {
  if (status === "active" && validUntil && new Date(validUntil).getTime() <= now) return "expired";
  return status as AccountStatus;
}
export const STATUS_LABEL: Record<string, string> = { pending: "Pendente", trial: "Em teste", active: "Ativo", suspended: "Suspenso", expired: "Vencido", accepted: "Aceito", rejected: "Recusado", cancelled: "Cancelado" };
export const OPERATION_LABEL: Record<string, string> = { purchase: "Compra", activation: "Ativação", renewal: "Renovação", upgrade: "Upgrade", adjustment: "Ajuste", transfer_out: "Transferência enviada", transfer_in: "Créditos do Master" };

/** Commercial change preview; the locked database operation remains authoritative. */
export function planChangePreview(balance: number, plan: string, account: { plan: string; status: string; validUntil: string | null }, now = Date.now()) {
  const active = account.status === "active" && !!account.validUntil && new Date(account.validUntil).getTime() > now;
  const difference = planCredits(plan) - planCredits(account.plan);
  const downgrade = active && difference < 0;
  const operation = active && difference > 0 ? "upgrade" : account.validUntil ? "renewal" : "activation";
  const cost = downgrade ? 0 : operation === "upgrade" ? difference : planCredits(plan);
  const expires = operation === "upgrade" ? account.validUntil : new Date(Math.max(now, account.validUntil ? new Date(account.validUntil).getTime() : now) + 30 * 86400000).toISOString();
  return { operation, cost, remaining: balance - cost, allowed: !downgrade && account.status !== "suspended" && cost > 0 && balance >= cost, downgrade, expires };
}

/** Preview shown before confirming an activation/renewal. */
export function activationPreview(balance: number, plan: string) {
  const cost = planCredits(plan);
  return { cost, remaining: balance - cost, allowed: cost > 0 && balance >= cost };
}

export const activateInput = z.object({ accountId: z.string().uuid(), plan: z.enum(["start", "pro", "master"]), requestId: z.string().uuid() }).strict();
export const createMasterInput = z.object({ email: z.string().trim().email().max(254) }).strict();
export const masterStatusInput = z.object({ masterId: z.string().uuid(), status: z.enum(["active", "suspended"]) }).strict();
export const deleteMasterInput = z.object({ masterId: z.string().uuid() }).strict();
export const editTransactionInput = z.object({ id: z.string().uuid(), description: z.string().trim().max(200) }).strict();
export const adjustCreditsInput = z.object({ masterId: z.string().uuid(), amount: z.number().int().min(-100000).max(100000).refine((n) => n !== 0), description: z.string().trim().max(200), requestId: z.string().uuid() }).strict();
export const CREDIT_PACKAGES = [5, 10, 20, 50, 100] as const;
// Largest quantity whose discounted total fits the existing integer cents field.
export const MAX_CREDIT_QUANTITY = 2045222;
export const creditQuantityInput = z.number().int("Informe uma quantidade inteira.").min(1, "Informe pelo menos 1 crédito.").max(MAX_CREDIT_QUANTITY, "Quantidade acima do limite por pedido.");
export const DEFAULT_CREDIT_UNIT_CENTS = 1500;
export const DEFAULT_DISCOUNT_TIERS = [{ minCredits: 200, percent: 10 }, { minCredits: 300, percent: 15 }, { minCredits: 500, percent: 20 }, { minCredits: 1000, percent: 30 }];
export const creditPricingInput = z.object({
  unitPriceCents: z.number().int().positive().max(2147483647),
  discountTiers: z.array(z.object({ minCredits: creditQuantityInput, percent: z.number().int().min(0).max(99) }).strict()).max(10),
}).strict().superRefine(({ discountTiers }, ctx) => {
  discountTiers.forEach((tier, index) => {
    const previous = discountTiers[index - 1];
    if (previous && (tier.minCredits <= previous.minCredits || tier.percent < previous.percent)) ctx.addIssue({ code: "custom", path: ["discountTiers", index], message: "Use quantidades crescentes e descontos iguais ou maiores que a faixa anterior." });
  });
});
export type CreditPricing = z.infer<typeof creditPricingInput>;
export const creditDiscountPercent = (credits: number, tiers = DEFAULT_DISCOUNT_TIERS) => tiers.reduce((discount, tier) => credits >= tier.minCredits ? Math.max(discount, tier.percent) : discount, 0);
export const creditPackageCents = (credits: number, unitPriceCents = DEFAULT_CREDIT_UNIT_CENTS, tiers = DEFAULT_DISCOUNT_TIERS) => Math.max(1, Math.round(credits * unitPriceCents * (100 - creditDiscountPercent(credits, tiers)) / 100));
export type CreditPriceTier = { minCredits: number; unitPriceCents: number };
export const creditPriceTiersSchema = z.array(z.object({ minCredits: creditQuantityInput, unitPriceCents: z.number().int().positive().max(2147483647) }).strict()).max(10).superRefine((tiers, ctx) => {
  tiers.forEach((t, i) => { const p = tiers[i - 1]; if (p && t.minCredits <= p.minCredits) ctx.addIssue({ code: "custom", path: [i], message: "Use quantidades crescentes." }); });
});
/** Unit price of the highest tier reached; below the first tier, the first tier's price applies. */
export const tierUnitPrice = (credits: number, tiers: CreditPriceTier[]) => [...tiers].sort((a, b) => b.minCredits - a.minCredits).find((t) => credits >= t.minCredits)?.unitPriceCents ?? [...tiers].sort((a, b) => a.minCredits - b.minCredits)[0]?.unitPriceCents ?? DEFAULT_CREDIT_UNIT_CENTS;
/** Order total: Master price table when set, otherwise unit price with percentage discounts. */
export const creditOrderCents = (credits: number, unitPriceCents: number, discountTiers: typeof DEFAULT_DISCOUNT_TIERS, priceTiers: CreditPriceTier[] = []) => priceTiers.length ? credits * tierUnitPrice(credits, priceTiers) : creditPackageCents(credits, unitPriceCents, discountTiers);
export const masterCreditPriceInput = z.object({ masterId: z.string().uuid(), unitPriceCents: z.number().int().positive().max(2147483647).nullable(), priceTiers: creditPriceTiersSchema.optional() }).strict();
export const requestCreditsInput = z.object({ credits: creditQuantityInput, requestId: z.string().uuid() }).strict();
export const confirmOrderInput = z.object({ orderId: z.string().uuid() }).strict();

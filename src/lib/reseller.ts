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

export type AccountStatus = "pending" | "active" | "suspended" | "expired";
/** Active accounts past their validity are shown as expired. */
export function effectiveStatus(status: string, validUntil: string | null, now = Date.now()): AccountStatus {
  if (status === "active" && validUntil && new Date(validUntil).getTime() <= now) return "expired";
  return status as AccountStatus;
}
export const STATUS_LABEL: Record<string, string> = { pending: "Pendente", active: "Ativo", suspended: "Suspenso", expired: "Vencido", accepted: "Aceito", rejected: "Recusado", cancelled: "Cancelado" };
export const OPERATION_LABEL: Record<string, string> = { purchase: "Compra", activation: "Ativação", renewal: "Renovação", adjustment: "Ajuste" };

/** Preview shown before confirming an activation/renewal. */
export function activationPreview(balance: number, plan: string) {
  const cost = planCredits(plan);
  return { cost, remaining: balance - cost, allowed: cost > 0 && balance >= cost };
}

export const activateInput = z.object({ accountId: z.string().uuid(), plan: z.enum(["start", "pro", "master"]), requestId: z.string().uuid() }).strict();
export const createMasterInput = z.object({ email: z.string().trim().email().max(254) }).strict();
export const masterStatusInput = z.object({ masterId: z.string().uuid(), status: z.enum(["active", "suspended"]) }).strict();
export const deleteMasterInput = z.object({ masterId: z.string().uuid() }).strict();
export const adjustCreditsInput = z.object({ masterId: z.string().uuid(), amount: z.number().int().min(-100000).max(100000).refine((n) => n !== 0), description: z.string().trim().min(1).max(200), requestId: z.string().uuid() }).strict();
export const CREDIT_PACKAGES = [5, 10, 20, 50, 100] as const;
export const creditPackageCents = (credits: number) => credits * 1500;
export const requestCreditsInput = z.object({ credits: z.number().refine((n) => CREDIT_PACKAGES.some((p) => p === n)), requestId: z.string().uuid() }).strict();
export const confirmOrderInput = z.object({ orderId: z.string().uuid() }).strict();

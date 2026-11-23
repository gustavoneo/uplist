import { z } from "zod";
import { PLANS, bulkDnsLimit } from "./license-plans";
import type { ResellerPlan } from "./reseller";

const items = z.array(z.string().trim().min(1).max(160)).max(8);
export const planBenefitsSchema = z.object({ start: items.optional(), pro: items.optional(), master: items.optional() }).strict();
export type PlanBenefits = z.infer<typeof planBenefitsSchema>;
export function readPlanBenefits(value: unknown): PlanBenefits {
  const parsed = planBenefitsSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}
export function planCapabilities(plan: ResellerPlan) {
  return { devices: PLANS[plan].macs, bulkDns: bulkDnsLimit(PLANS[plan]) };
}
export function fixedPlanBenefits(plan: ResellerPlan): string[] {
  const limits = planCapabilities(plan);
  return [
    Number.isFinite(limits.devices) ? `Até ${limits.devices} aparelhos (TVs/MACs) cadastrados` : "Aparelhos (TVs/MACs) ilimitados",
    Number.isFinite(limits.devices) ? `Troca de DNS em massa para até ${limits.bulkDns} TVs por vez` : `Troca de DNS em massa em lotes de até ${limits.bulkDns} TVs por vez (proteção contra bloqueio)`,
    "Suporte a todos os players integrados disponíveis",
  ];
}
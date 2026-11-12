import { personKey, type Client } from "@/lib/clients";

export type PlanId = "trial" | "start" | "pro" | "master" | "legacy";
export interface PlanLimits { id: PlanId; label: string; people: number; macs: number; dns: number }

const INF = Number.POSITIVE_INFINITY;
export const PLANS: Record<PlanId, PlanLimits> = {
  trial: { id: "trial", label: "Teste grátis", people: 5, macs: 10, dns: 1 },
  start: { id: "start", label: "Start", people: INF, macs: 50, dns: INF },
  pro: { id: "pro", label: "Pro", people: INF, macs: 300, dns: INF },
  master: { id: "master", label: "Master", people: INF, macs: INF, dns: INF },
  // current single "UpLIST Mensal" subscribers keep unlimited access
  legacy: { id: "legacy", label: "Mensal", people: INF, macs: INF, dns: INF },
};

/** Maps Forgent PRO's plan_name to local limits. */
export function planFor(planName: string | null | undefined, trial: boolean): PlanLimits {
  if (trial) return PLANS.trial;
  const n = (planName ?? "").toLowerCase();
  if (n.includes("master")) return PLANS.master;
  if (n.includes("pro")) return PLANS.pro;
  if (n.includes("start")) return PLANS.start;
  return PLANS.legacy;
}

export const planUsage = (all: Client[]) => ({ people: new Set(all.map(personKey)).size, macs: all.length });

export function planLimitError(all: Client[], c: Client, plan: PlanLimits): string | null {
  if (all.some((x) => x.id === c.id)) return null;
  const u = planUsage([...all, c]);
  const tail = plan.id === "trial" ? "Ative sua assinatura para continuar cadastrando." : "Faça upgrade do plano para continuar cadastrando.";
  if (u.people > plan.people) return `O plano ${plan.label} permite até ${plan.people} clientes. ${tail}`;
  if (u.macs > plan.macs) return `O plano ${plan.label} permite até ${plan.macs} MACs. ${tail}`;
  return null;
}

export const dnsLimitError = (count: number, plan: PlanLimits) =>
  count >= plan.dns ? `O plano ${plan.label} permite até ${plan.dns} DNS próprias. Faça upgrade do plano para salvar mais.` : null;

/** Max TVs per bulk DNS swap: same as the plan's MAC cap (Start 50, Pro 300, trial 10). */
export const bulkDnsLimit = (plan: PlanLimits) => plan.macs;

export const bulkDnsLimitMsg = (plan: PlanLimits) =>
  plan.id === "trial"
    ? `No teste grátis a troca em massa vai até ${plan.macs} TVs. Ative sua assinatura para liberar mais.`
    : `O plano ${plan.label} permite trocar o DNS de até ${plan.macs} TVs por vez. Faça upgrade para trocar mais.`;

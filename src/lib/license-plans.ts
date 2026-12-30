import { personKey, type Client } from "@/lib/clients";

export type PlanId = "trial" | "start" | "pro" | "master" | "colaborador" | "legacy";
export type SelfServicePlanId = "start" | "pro" | "master";
export type PaidPlanId = "start" | "pro" | "master" | "colaborador";

export interface PlanLimits {
  id: PlanId;
  label: string;
  fullName: string;
  priceCents: number;
  people: number;
  macs: number;
  dns: number;
  adminOnly?: boolean;
  summary: string;
}

const INF = Number.POSITIVE_INFINITY;

export const PLANS: Record<PlanId, PlanLimits> = {
  trial: {
    id: "trial",
    label: "Teste grátis",
    fullName: "Teste grátis (3 dias)",
    priceCents: 0,
    people: 5,
    macs: 10,
    dns: 1,
    summary: "Até 5 clientes, 10 aparelhos e 1 DNS própria",
  },
  start: {
    id: "start",
    label: "Start",
    fullName: "UpLIST Start",
    priceCents: 2990,
    people: INF,
    macs: 50,
    dns: INF,
    summary: "Até 50 aparelhos · clientes e DNS ilimitados",
  },
  pro: {
    id: "pro",
    label: "Pro",
    fullName: "UpLIST Pro",
    priceCents: 5990,
    people: INF,
    macs: 300,
    dns: INF,
    summary: "Até 300 aparelhos · clientes e DNS ilimitados",
  },
  master: {
    id: "master",
    label: "Master",
    fullName: "UpLIST Master",
    priceCents: 9990,
    people: INF,
    macs: INF,
    dns: INF,
    summary: "Aparelhos, clientes e DNS ilimitados",
  },
  colaborador: {
    id: "colaborador",
    label: "Colaborador",
    fullName: "UpLIST Colaborador",
    priceCents: 990,
    people: INF,
    macs: INF,
    dns: INF,
    adminOnly: true,
    summary: "Acesso ilimitado · plano exclusivo atribuído pelo administrador",
  },
  // Assinantes legados "UpLIST Mensal" mantêm acesso ilimitado
  legacy: {
    id: "legacy",
    label: "Mensal",
    fullName: "UpLIST Mensal",
    priceCents: 2990,
    people: INF,
    macs: INF,
    dns: INF,
    summary: "Plano legado com acesso ilimitado",
  },
};

export const SELF_SERVICE_PLAN_IDS: readonly SelfServicePlanId[] = ["start", "pro", "master"];
export const PAID_PLAN_IDS: readonly PaidPlanId[] = ["start", "pro", "master", "colaborador"];
export const ADMIN_ASSIGNABLE_PLAN_IDS: readonly PlanId[] = ["start", "pro", "master", "colaborador", "trial"];
export const SELF_SERVICE_PLANS: readonly PlanLimits[] = SELF_SERVICE_PLAN_IDS.map((id) => PLANS[id]);

export function planById(id: string | null | undefined): PlanLimits | null {
  if (!id) return null;
  const key = id.toLowerCase() as PlanId;
  return key in PLANS ? PLANS[key] : null;
}

export function isSelfServicePlanId(id: string): id is SelfServicePlanId {
  return (SELF_SERVICE_PLAN_IDS as readonly string[]).includes(id);
}

export function isPaidPlanId(id: string): id is PaidPlanId {
  return (PAID_PLAN_IDS as readonly string[]).includes(id);
}

export function formatBrl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents || 0) / 100);
}

/** Maps a stored plan_name or plan_id to local limits. */
export function planFor(planName: string | null | undefined, trial: boolean): PlanLimits {
  if (trial) return PLANS.trial;
  const n = (planName ?? "").toLowerCase();
  if (n.includes("colaborador")) return PLANS.colaborador;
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

/** Safety cap per bulk DNS run so official portals are not flooded, even on unlimited plans. */
export const BULK_DNS_SAFETY_CAP = 500;
/** Max TVs per bulk DNS swap: plan MAC cap (Start 50, Pro 300, trial 10), never above the safety cap. */
export const bulkDnsLimit = (plan: PlanLimits) => Math.min(plan.macs, BULK_DNS_SAFETY_CAP);

export const bulkDnsLimitMsg = (plan: PlanLimits) =>
  plan.id === "trial"
    ? `No teste grátis a troca em massa vai até ${plan.macs} TVs. Ative sua assinatura para liberar mais.`
    : !Number.isFinite(plan.macs)
      ? `Por segurança e para evitar bloqueio nos portais dos aplicativos, a troca é feita em lotes de até ${BULK_DNS_SAFETY_CAP} TVs por vez. Conclua este lote e depois dispare os próximos.`
      : `O plano ${plan.label} permite trocar o DNS de até ${plan.macs} TVs por vez. Faça upgrade para trocar mais.`;

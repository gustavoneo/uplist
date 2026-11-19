import { z } from "zod";
import type { LicenseState } from "./license";

export const commercialLicenseSchema = z.object({
  model: z.enum(["owner", "commercial_master", "commercial_reseller"]),
  scope: z.enum(["app", "management"]), valid: z.boolean(), status: z.string(),
  plan: z.enum(["start", "pro", "master"]).optional(),
  expires_at: z.string().nullable().optional(), master_contact: z.string().nullable().optional(),
  device_limit: z.number().int().nonnegative().nullable(), trial: z.boolean().optional(),
});

export function commercialLicense(value: unknown): LicenseState | null {
  if (value === null) return null;
  const data = commercialLicenseSchema.parse(value);
  const message = data.trial ? "Teste grátis de 3 dias ativo." : data.model === "commercial_master" ? (data.status === "suspended" ? "Seu acesso comercial está suspenso. Apenas consultas estão disponíveis." : "Acesso comercial autorizado pelo Owner.")
    : data.valid ? "Licença comercial ativa."
    : data.status === "pending" ? "Aguardando ativação pelo seu Master."
    : data.status === "suspended" ? "Sua licença comercial está suspensa. Fale com seu Master."
    : "Sua assinatura comercial venceu. Solicite a renovação ao seu Master.";
  return { model: data.model, scope: data.scope, deviceLimit: data.device_limit, masterContact: data.master_contact ?? null,
    valid: data.valid, allowed: data.valid, status: data.status, expires_at: data.expires_at ?? null, paid_until: data.expires_at ?? null,
    plan_name: data.trial ? "Teste grátis" : data.plan ? `UpList ${data.plan[0]?.toUpperCase()}${data.plan.slice(1)}` : null,
    message, token: null, offline: false, trial: !!data.trial, renew_url: null, reminder: "" };
}

export const isDirectLicense = (license: LicenseState | null) => !license?.model || license.model === "direct";
export const commercialManagementPath = (path: string) => path === "/revenda";
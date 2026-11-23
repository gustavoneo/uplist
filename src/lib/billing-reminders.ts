import { whatsappLink } from "./master-pix";

const DAY = 86400000;
export type ReminderKind = "tomorrow" | "today" | "expired";

/** Days between local calendar dates (deadline minus now). */
function dayDiff(deadline: number, now: number) {
  const a = new Date(deadline); a.setHours(0, 0, 0, 0);
  const b = new Date(now); b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / DAY);
}

/** Which billing reminder fits: 1 day left, due today, or already expired. */
export function reminderKind(validUntil: string | null, now = Date.now()): ReminderKind | null {
  const t = validUntil ? Date.parse(validUntil) : NaN;
  if (!Number.isFinite(t)) return null;
  if (t <= now) return "expired";
  const d = dayDiff(t, now);
  return d <= 0 ? "today" : d === 1 ? "tomorrow" : null;
}

export const REMINDER_LABEL: Record<ReminderKind, string> = { tomorrow: "Falta 1 dia", today: "Vence hoje", expired: "Plano venceu" };

export function reminderMessage(kind: ReminderKind, name: string | null | undefined, trial: boolean) {
  const hi = `Olá${name?.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ""}!`;
  const what = trial ? "seu período de teste do UpLIST" : "seu plano do UpLIST";
  if (kind === "tomorrow") return `${hi} Passando para avisar que ${what} vence amanhã. Renove agora para continuar usando sem interrupção. Posso ativar seu plano?`;
  if (kind === "today") return `${hi} ${trial ? "Seu período de teste" : "Seu plano"} do UpLIST vence hoje. Renove agora para não perder o acesso às suas listas e aparelhos. Posso ativar para você?`;
  return `${hi} ${trial ? "Seu período de teste" : "Seu plano"} do UpLIST venceu. Seus clientes e listas continuam salvos — é só renovar para voltar a usar. Quer que eu ative agora?`;
}

/** Link to the client's registered WhatsApp with the reminder text; null without a valid phone. */
export function reminderLink(phone: string | null | undefined, kind: ReminderKind, name: string | null | undefined, trial: boolean) {
  return whatsappLink(phone ?? null, reminderMessage(kind, name, trial));
}

/** Trial accounts still inside the 3-day window, soonest first. */
export function activeTrials<T extends { status: string; validUntil: string | null }>(rows: T[], now = Date.now()) {
  return rows.filter((a) => a.status === "trial" && !!a.validUntil && Date.parse(a.validUntil) > now).sort((a, b) => (a.validUntil ?? "").localeCompare(b.validUntil ?? ""));
}

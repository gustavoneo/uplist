export const TRIAL_DAYS = 3;

export interface PlanProfile { plan_status: string; trial_ends_at: string; paid_until: string | null }

export type Access =
  | { allowed: true; kind: "trial" | "paid"; endsAt: Date; daysLeft: number }
  | { allowed: false; kind: "expired"; endsAt: Date };

export function accessFor(p: PlanProfile, now: Date = new Date()): Access {
  const paid = p.paid_until ? new Date(p.paid_until) : null;
  if (paid && paid > now) return { allowed: true, kind: "paid", endsAt: paid, daysLeft: Math.ceil((+paid - +now) / 864e5) };
  const trial = new Date(p.trial_ends_at);
  if (trial > now) return { allowed: true, kind: "trial", endsAt: trial, daysLeft: Math.ceil((+trial - +now) / 864e5) };
  return { allowed: false, kind: "expired", endsAt: paid && paid > trial ? paid : trial };
}

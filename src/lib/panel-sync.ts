import { z } from "zod";

export const PANEL_SYNC_INTERVAL_MS = 30 * 60 * 1000;
export const panelHealthSchema = z.object({
  status: z.enum(["checking", "active", "expired", "unavailable"]),
  total: z.number().int().nonnegative().optional(),
  username: z.string().max(200).optional(),
  balance: z.string().max(100).optional(),
  checkedAt: z.string().datetime().optional(),
  message: z.string().max(1000).optional(),
}).strict();
export const panelSyncClaimSchema = z.object({
  allowed: z.boolean(), claimId: z.string().uuid().optional(),
  nextSyncAt: z.string().optional(), health: panelHealthSchema.nullable().optional(),
});
export function syncRemainingSeconds(nextSyncAt: string | undefined, now = Date.now()) {
  const end = nextSyncAt ? Date.parse(nextSyncAt) : 0;
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
}
export function syncCountdown(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
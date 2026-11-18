/** Extra pause between TVs in a bulk send; grows with batch size to stay gentle on official portals. */
export function bulkSpacingMs(count: number): number {
  if (count >= 50) return 1500;
  if (count >= 20) return 800;
  return 0;
}

/** IDs that failed in the last batch, for an explicit user-triggered retry (never automatic). */
export function failedIds(status: Record<string, { state: string }>): string[] {
  return Object.entries(status).filter(([, s]) => s.state === "fail").map(([id]) => id);
}

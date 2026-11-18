import { z } from "zod";

export const usageFilterInput = z.object({ userId: z.string().uuid().nullable(), days: z.union([z.literal(7), z.literal(14), z.literal(30)]) }).strict();
export type UsageRow = { user_id: string; area: string; day: string; visits: number };
export function summarizeUsage(rows: UsageRow[], area = "all") {
  const selected = rows.filter((row) => area === "all" || row.area === area);
  const ranking = new Map<string, { area: string; visits: number; users: Set<string> }>();
  const daily = new Map<string, number>();
  for (const row of selected) {
    const entry = ranking.get(row.area) ?? { area: row.area, visits: 0, users: new Set<string>() };
    entry.visits += row.visits;
    entry.users.add(row.user_id);
    ranking.set(row.area, entry);
    daily.set(row.day, (daily.get(row.day) ?? 0) + row.visits);
  }
  return {
    total: selected.reduce((sum, row) => sum + row.visits, 0),
    users: new Set(selected.map((row) => row.user_id)).size,
    ranking: [...ranking.values()].map((row) => ({ area: row.area, visits: row.visits, users: row.users.size })).sort((a, b) => b.visits - a.visits || a.area.localeCompare(b.area)),
    daily: [...daily].map(([day, visits]) => ({ day, visits })).sort((a, b) => a.day.localeCompare(b.day)),
  };
}
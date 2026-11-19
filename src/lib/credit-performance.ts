export type CreditTx = { amount: number; operation: string; created_at: string };
const DAY = 86400000;
const USE = new Set(["activation", "renewal", "upgrade"]);
/** Period summary from real statement rows; previous period enables honest comparisons. */
export function creditPerformance(rows: CreditTx[], days: number, now = Date.now()) {
  const start = now - days * DAY, prevStart = start - days * DAY;
  const sum = (from: number, to: number) => {
    const r = rows.filter((t) => { const at = Date.parse(t.created_at); return at >= from && at < to; });
    return {
      used: r.filter((t) => USE.has(t.operation)).reduce((s, t) => s + Math.abs(t.amount), 0),
      purchased: r.filter((t) => t.operation === "purchase").reduce((s, t) => s + Math.max(0, t.amount), 0),
      activations: r.filter((t) => t.operation === "activation").length,
      renewals: r.filter((t) => t.operation === "renewal" || t.operation === "upgrade").length,
    };
  };
  const series = Array.from({ length: days }, (_, i) => {
    const from = start + i * DAY, s = sum(from, from + DAY);
    return { day: new Date(from).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), usados: s.used, comprados: s.purchased };
  });
  return { current: sum(start, now + 1), previous: sum(prevStart, start), series };
}
export const change = (current: number, previous: number) => previous === 0 ? null : Math.round(((current - previous) / previous) * 100);
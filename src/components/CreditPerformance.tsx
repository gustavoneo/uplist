import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingUp } from "lucide-react";
import { change, creditPerformance, type CreditTx } from "@/lib/credit-performance";
import { Button } from "@/components/ui/button";

const PERIODS = [7, 30, 90];
export function CreditPerformance({ rows }: { rows: CreditTx[] }) {
  const [days, setDays] = useState(30);
  const gradientId = useId().replace(/:/g, "");
  const p = creditPerformance(rows, days);
  const items = [
    { label: "Créditos usados", key: "used" as const },
    { label: "Ativações", key: "activations" as const },
    { label: "Renovações e upgrades", key: "renewals" as const },
    { label: "Créditos comprados", key: "purchased" as const },
  ];
  return <section className="credit-performance">
    <header><div className="flex items-center gap-3"><span className="master-icon-tile"><TrendingUp className="h-4 w-4" /></span><h2>Desempenho de créditos</h2></div>
      <div className="flex gap-1" role="group" aria-label="Período">{PERIODS.map((d) => <Button key={d} variant="ghost" size="sm" type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} dias</Button>)}</div></header>
    <div className="credit-performance-metrics">{items.map((item) => { const c = p.current[item.key], diff = change(c, p.previous[item.key]); return <div key={item.key}><span>{item.label}</span><strong>{c.toLocaleString("pt-BR")}</strong><small data-tone={diff === null ? "none" : diff >= 0 ? "up" : "down"}>{diff === null ? "sem comparação" : `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}% vs. período anterior`}</small></div>; })}</div>
    <div className="credit-performance-chart" aria-label={`Créditos usados e comprados nos últimos ${days} dias`}>
      <ResponsiveContainer width="100%" height={260}><AreaChart data={p.series} margin={{ left: 0, right: 12, top: 18, bottom: 8 }}>
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--perf-used)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--perf-used)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="day" axisLine={false} tickLine={false} tickMargin={12} padding={{ left: 12, right: 12 }} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval="preserveStartEnd" minTickGap={40} /><YAxis width={44} axisLine={false} tickLine={false} tickMargin={8} allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }} />
        <Area type="linear" dataKey="usados" name="Créditos usados" stroke="var(--perf-used)" fill={`url(#${gradientId})`} strokeWidth={2.5} isAnimationActive={false} />
        <Area type="linear" dataKey="comprados" name="Créditos comprados" stroke="var(--perf-bought)" fill="transparent" strokeWidth={2.5} isAnimationActive={false} />
      </AreaChart></ResponsiveContainer>
      <div className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><i className="perf-dot" data-kind="used" />Créditos usados</span><span className="flex items-center gap-2"><i className="perf-dot" data-kind="bought" />Créditos comprados</span></div>
    </div>
  </section>;
}
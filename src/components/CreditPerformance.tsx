import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingUp } from "lucide-react";
import { change, creditPerformance, type CreditTx } from "@/lib/credit-performance";

const PERIODS = [7, 30, 90];
export function CreditPerformance({ rows }: { rows: CreditTx[] }) {
  const [days, setDays] = useState(30);
  const p = creditPerformance(rows, days);
  const items = [
    { label: "Créditos usados", key: "used" as const },
    { label: "Ativações", key: "activations" as const },
    { label: "Renovações e upgrades", key: "renewals" as const },
    { label: "Créditos comprados", key: "purchased" as const },
  ];
  return <section className="credit-performance">
    <header><div className="flex items-center gap-3"><span className="master-icon-tile"><TrendingUp className="h-4 w-4" /></span><h2>Desempenho de créditos</h2></div>
      <div className="flex gap-1" role="group" aria-label="Período">{PERIODS.map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} dias</button>)}</div></header>
    <div className="credit-performance-metrics">{items.map((item) => { const c = p.current[item.key], diff = change(c, p.previous[item.key]); return <div key={item.key}><span>{item.label}</span><strong>{c.toLocaleString("pt-BR")}</strong><small data-tone={diff === null ? "none" : diff >= 0 ? "up" : "down"}>{diff === null ? "sem comparação" : `${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}% vs. período anterior`}</small></div>; })}</div>
    <div className="credit-performance-chart" aria-label={`Créditos usados e comprados nos últimos ${days} dias`}>
      <ResponsiveContainer width="100%" height={220}><AreaChart data={p.series} margin={{ left: -20, right: 8, top: 10 }}>
        <defs><linearGradient id="perf-used" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--perf-used)" stopOpacity={0.45} /><stop offset="100%" stopColor="var(--perf-used)" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} interval="preserveStartEnd" minTickGap={40} /><YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} />
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--foreground)" }} />
        <Area type="linear" dataKey="usados" name="Créditos usados" stroke="var(--perf-used)" fill="url(#perf-used)" strokeWidth={2} />
        <Area type="linear" dataKey="comprados" name="Créditos comprados" stroke="var(--perf-bought)" fill="transparent" strokeWidth={2} />
      </AreaChart></ResponsiveContainer>
      <div className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><i className="perf-dot" data-kind="used" />Créditos usados</span><span className="flex items-center gap-2"><i className="perf-dot" data-kind="bought" />Créditos comprados</span></div>
    </div>
  </section>;
}
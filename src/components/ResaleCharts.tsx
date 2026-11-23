import { useState } from "react";
import { BarChart3, ChartPie, Users } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { Button } from "@/components/ui/button";
import { effectiveStatus, RESELLER_PLANS } from "@/lib/reseller";

type Account = { plan: string; status: string; validUntil: string | null; trialOnly?: boolean };

export function ResaleCharts({ accounts, onAccounts, initialView = "bars" }: {
  initialView?: "bars" | "donut";
  accounts: Account[];
  onAccounts: (status: string) => void;
}) {
  const [view, setView] = useState<"bars" | "donut">(initialView);
  const [group, setGroup] = useState<"plans" | "status">("plans");
  const rows = group === "plans"
    ? [...RESELLER_PLANS.map((plan) => ({ id: plan.id, label: plan.label, value: accounts.filter((a) => a.plan === plan.id && !!a.validUntil && !a.trialOnly).length })),
      { id: "trial", label: "Em teste (3 dias)", value: accounts.filter((a) => a.trialOnly && a.status === "trial").length },
      { id: "trial-ended", label: "Teste encerrado", value: accounts.filter((a) => a.trialOnly && a.status !== "trial").length },
      { id: "pending", label: "Sem plano ativado", value: accounts.filter((a) => !a.validUntil).length }]
    : [{ id: "active", label: "Ativos" }, { id: "trial", label: "Em teste" }, { id: "pending", label: "Aguardando ativação" }, { id: "expired", label: "Vencidos" }, { id: "suspended", label: "Suspensos" }]
      .map((row) => ({ ...row, value: accounts.filter((a) => effectiveStatus(a.status, a.validUntil) === row.id).length }));
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return <section className="resale-charts min-w-0" aria-label="Distribuição da carteira de clientes">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="dashboard-kicker">Carteira de clientes</p><h2>{group === "plans" ? "Clientes por plano" : "Situação dos clientes"}</h2></div>
      <div className="flex gap-1" role="group" aria-label="Formato do gráfico">
        <Button size="icon" variant={view === "bars" ? "secondary" : "ghost"} aria-label="Gráfico de barras" title="Gráfico de barras" aria-pressed={view === "bars"} onClick={() => setView("bars")}><BarChart3 /></Button>
        <Button size="icon" variant={view === "donut" ? "secondary" : "ghost"} aria-label="Gráfico de rosca" title="Gráfico de rosca" aria-pressed={view === "donut"} onClick={() => setView("donut")}><ChartPie /></Button>
      </div>
    </div>
    <div className="resale-chart-groups mt-4 flex gap-1 border-b pb-3" role="group" aria-label="Agrupar clientes">
      <Button size="sm" variant={group === "plans" ? "secondary" : "ghost"} aria-pressed={group === "plans"} onClick={() => setGroup("plans")}>Por plano</Button>
      <Button size="sm" variant={group === "status" ? "secondary" : "ghost"} aria-pressed={group === "status"} onClick={() => setGroup("status")}>Por situação</Button>
    </div>
    {view === "donut" && <div className="resale-donut relative">
      {total > 0 ? <ResponsiveContainer width="100%" height="100%"><PieChart margin={{ top: 12, bottom: 12, left: 12, right: 12 }}><Pie data={rows.filter((r) => r.value > 0)} dataKey="value" nameKey="label" innerRadius="60%" outerRadius="85%" paddingAngle={3} stroke="var(--card)" isAnimationActive={false}>
        {rows.filter((r) => r.value > 0).map((row) => <Cell key={row.id} fill={row.id === "trial" ? "var(--resale-chart-trial)" : row.id === "trial-ended" ? "var(--resale-chart-trial-ended)" : `var(--resale-chart-${rows.indexOf(row) + 1})`} />)}
      </Pie></PieChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-muted-foreground"><Users className="h-10 w-10" /></div>}
      {total > 0 && <div className="resale-donut-total"><strong>{total}</strong><span>clientes</span></div>}
    </div>}
    <div className="resale-chart-legend mt-4 space-y-2">
      {rows.map((row, index) => <div key={row.id} className="resale-chart-row" data-color={index + 1} {...(row.id === "trial" ? { "data-trial": true } : row.id === "trial-ended" ? { "data-trial-ended": true } : {})}>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 text-sm"><span className="resale-chart-swatch" />{row.label}</span>
          <span className="shrink-0 text-sm tabular-nums"><strong>{row.value}</strong><span className="ml-2 text-xs text-muted-foreground">{total ? Math.round(row.value / total * 100) : 0}%</span></span>
        </div>
        {view === "bars" && <progress className="mt-2 h-3 w-full" aria-label={`${row.label} · ${row.value} clientes`} value={row.value} max={Math.max(total, 1)} />}
        {group === "status" && row.value > 0 && <Button className="mt-1 h-7 px-0 text-xs" variant="link" onClick={() => onAccounts(row.id)}>Ver clientes</Button>}
      </div>)}
    </div>
    {!total && <p className="mt-4 text-sm text-muted-foreground">Nenhum cliente nesta carteira.</p>}
  </section>;
}
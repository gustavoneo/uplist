import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3, ChartBar, ChartPie, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ADMIN_AREAS } from "@/lib/admin";
import { summarizeUsage, type UsageRow } from "@/lib/usage-insights";
import { getUsageInsights } from "@/lib/usage-insights.functions";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

const areaLabel = (id: string) => ADMIN_AREAS.find((area) => area.id === id)?.label ?? id;
const areaColor = (id: string) => `var(--usage-${id}, var(--primary))`;
export function UsageChart({ rows, mode }: { rows: ReturnType<typeof summarizeUsage>["ranking"]; mode: "horizontal" | "vertical" | "pie" }) {
  const total = rows.reduce((sum, row) => sum + row.visits, 0);
  const data = rows.map((row) => ({ ...row, name: areaLabel(row.area), fill: areaColor(row.area), share: total ? Math.round(row.visits / total * 1000) / 10 : 0 }));
  const config = Object.fromEntries(ADMIN_AREAS.map((area) => [area.id, { label: area.label, color: areaColor(area.id) }]));
  if (!total) return <p className="border-y py-12 text-center text-sm text-muted-foreground">Nenhum acesso registrado para estes filtros.</p>;
  return <div className="usage-charts">
    <ChartContainer config={config} className="w-full aspect-auto" style={{ height: mode === "horizontal" ? Math.max(240, rows.length * 44) : mode === "vertical" ? 400 : 300 }} aria-label={`Uso por função: ${data.map((row) => `${row.name}, ${row.visits} acessos`).join("; ")}`}>
      {mode === "pie" ? <PieChart>
        <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="area" formatter={(value, _name, item) => <span className="font-medium">{areaLabel(item.payload.area)} · {value} acessos · {item.payload.share}%</span>} />} />
        <Pie data={data} dataKey="visits" nameKey="area" outerRadius={110} isAnimationActive={false} stroke="var(--card)" strokeWidth={3} label={({ percent }) => `${Math.round(percent * 100)}%`} labelLine={false}>
          {data.map((row) => <Cell key={row.area} fill={row.fill} />)}
        </Pie>
      </PieChart> : <BarChart data={data} layout={mode === "horizontal" ? "vertical" : "horizontal"} margin={mode === "horizontal" ? { left: 0, right: 32, top: 10, bottom: 0 } : { left: -20, right: 15, top: 24, bottom: 10 }} accessibilityLayer>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis type={mode === "horizontal" ? "number" : "category"} {...(mode === "vertical" ? { dataKey: "name" } : {})} allowDecimals={false} interval={0} angle={mode === "vertical" ? -55 : 0} textAnchor={mode === "vertical" ? "end" : "middle"} height={mode === "vertical" ? 130 : 30} tick={{ fontSize: 10 }} tickLine={false} />
        <YAxis type={mode === "horizontal" ? "category" : "number"} {...(mode === "horizontal" ? { dataKey: "name" } : {})} width={mode === "horizontal" ? 135 : 45} allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} />
        <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="area" formatter={(value, _name, item) => <span className="font-medium">{areaLabel(item.payload.area)} · {value} acessos · {item.payload.users} usuários</span>} />} />
        <Bar dataKey="visits" name="Acessos" radius={3} isAnimationActive={false} maxBarSize={36}>
          {data.map((row) => <Cell key={row.area} fill={row.fill} />)}
          <LabelList dataKey="visits" position={mode === "horizontal" ? "right" : "top"} fill="var(--foreground)" fontSize={11} />
        </Bar>
      </BarChart>}
    </ChartContainer>
    <ul className="grid gap-x-6 gap-y-3 pt-5 sm:grid-cols-2" aria-label="Legenda das funções">
      {data.map((row) => <li key={row.area} className="flex min-w-0 items-start gap-2 text-xs">
        <span className="usage-swatch mt-0.5" data-area={row.area} />
        <div className="min-w-0"><span className="font-semibold">{row.name}</span><span className="mt-0.5 block text-muted-foreground">{row.visits.toLocaleString("pt-BR")} acessos · {row.share}% · {row.users} usuários</span></div>
      </li>)}
    </ul>
  </div>;
}

export function UsageInsights({ accounts }: { accounts: { id: string; email: string | null }[] }) {
  const [account, setAccount] = useState("all");
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [area, setArea] = useState("all");
  const [mode, setMode] = useState<"horizontal" | "vertical" | "pie">("horizontal");
  const read = useServerFn(getUsageInsights);
  const query = useQuery<UsageRow[]>({ queryKey: ["owner-usage-insights", account, days], queryFn: () => read({ data: { userId: account === "all" ? null : account, days } }), staleTime: 60_000 });
  const summary = summarizeUsage(query.data ?? [], area);
  return <section className="usage-charts min-w-0 border-y py-6">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Funções mais acessadas</h2><Button size="icon" variant="ghost" aria-label="Atualizar uso das funções" title="Atualizar uso das funções" disabled={query.isFetching} onClick={() => query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin" : ""} /></Button></div>
    <div className="my-5 grid min-w-0 gap-3 sm:grid-cols-3">
      <div className="min-w-0"><label className="mb-1 block text-xs text-muted-foreground">Cliente</label><Select value={account} onValueChange={setAccount}><SelectTrigger className="w-full min-w-0 [&>span]:truncate" aria-label="Filtrar uso por cliente"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os clientes</SelectItem>{accounts.map((row) => <SelectItem key={row.id} value={row.id}>{row.email ?? row.id}</SelectItem>)}</SelectContent></Select></div>
      <div><label className="mb-1 block text-xs text-muted-foreground">Função</label><Select value={area} onValueChange={setArea}><SelectTrigger className="w-full" aria-label="Filtrar função acessada"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as funções</SelectItem>{ADMIN_AREAS.map((row) => <SelectItem key={row.id} value={row.id}>{row.label}</SelectItem>)}</SelectContent></Select></div>
      <div><label className="mb-1 block text-xs text-muted-foreground">Período</label><Select value={String(days)} onValueChange={(value) => setDays(value === "7" ? 7 : value === "14" ? 14 : 30)}><SelectTrigger className="w-full" aria-label="Filtrar período de uso"><SelectValue /></SelectTrigger><SelectContent>{[7, 14, 30].map((value) => <SelectItem key={value} value={String(value)}>Últimos {value} dias</SelectItem>)}</SelectContent></Select></div>
    </div>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm"><strong>{summary.total.toLocaleString("pt-BR")}</strong> acessos · <strong>{summary.users}</strong> usuários</p><div className="flex gap-1" role="group" aria-label="Tipo de gráfico">{([{ id: "horizontal", label: "Barras horizontais", icon: ChartBar }, { id: "vertical", label: "Barras verticais", icon: BarChart3 }, { id: "pie", label: "Gráfico de pizza", icon: ChartPie }] as const).map((item) => <Button key={item.id} size="icon" variant={mode === item.id ? "default" : "outline"} title={item.label} aria-label={item.label} aria-pressed={mode === item.id} onClick={() => setMode(item.id)}><item.icon className="h-4 w-4" /></Button>)}</div></div>
    {query.isPending ? <p role="status" className="py-12 text-center text-muted-foreground">Carregando acessos…</p> : query.isError ? <div role="alert" className="border-y py-8 text-sm"><p>Não foi possível carregar os acessos.</p><Button variant="outline" className="mt-3" onClick={() => query.refetch()}><RefreshCw />Tentar novamente</Button></div> : <UsageChart rows={summary.ranking} mode={mode} />}
  </section>;
}
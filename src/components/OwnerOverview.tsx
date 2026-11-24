import { useState } from "react";
import { Activity, ArrowUpRight, CalendarDays, ShieldCheck, Megaphone, SlidersHorizontal } from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { ADMIN_AREAS } from "@/lib/admin";
import type { getMasterDashboard } from "@/lib/admin.functions";
import type { OwnerSection } from "@/lib/owner-navigation";

type Data = Awaited<ReturnType<typeof getMasterDashboard>>;
export function OwnerOverview({ data, onSection }: { data: Data; onSection: (section: OwnerSection) => void }) {
  const [days, setDays] = useState<7 | 30>(30);
  const daily = [...data.usage.daily].sort((a, b) => a.day.localeCompare(b.day)).slice(-days).map((day) => ({ ...day, label: new Date(`${day.day}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) }));
  const ranking = [...data.usage.ranking].sort((a, b) => b.visits - a.visits).slice(0, 5);
  const max = Math.max(1, ...ranking.map((row) => row.visits));
  const recent = [...data.accounts].filter((a) => a.last_used_at).sort((a, b) => (b.last_used_at ?? "").localeCompare(a.last_used_at ?? "")).slice(0, 5);
  return <div className="owner-overview space-y-7">
    <section className="owner-pulse grid min-w-0 gap-6 border-y py-5 sm:grid-cols-3">
      {[{ label: "Usuários ativos hoje", value: data.usage.activeToday, icon: Activity }, { label: "Usuários ativos · 30 dias", value: data.usage.active30Days, icon: ShieldCheck }, { label: "Acessos às funções · 30 dias", value: data.usage.visits30Days, icon: CalendarDays }].map((item) => <div key={item.label} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3"><div><p className="text-xs text-muted-foreground">{item.label}</p><strong className="mt-2 block text-3xl font-bold tabular-nums">{item.value.toLocaleString("pt-BR")}</strong></div><item.icon className="h-4 w-4 shrink-0 text-primary" /></div>)}
    </section>
    <div className="owner-analysis-grid">
      <section className="min-w-0">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="min-w-0"><p className="owner-eyebrow">Evolução</p><h2>Acessos ao longo do tempo</h2></div><div className="flex shrink-0 gap-1" role="group" aria-label="Período da evolução">{([7, 30] as const).map((value) => <Button key={value} size="sm" variant={days === value ? "secondary" : "ghost"} aria-pressed={days === value} onClick={() => setDays(value)}>{value}d</Button>)}</div></header>
        <p className="mt-2 text-xs text-muted-foreground">Acessos diários às funções da plataforma</p>
        {daily.some((day) => day.visits > 0) ? <ChartContainer config={{ visits: { label: "Acessos", color: "var(--primary)" } }} className="owner-evolution-chart mt-5 aspect-auto w-full" aria-label="Evolução dos acessos diários"><AreaChart data={daily} margin={{ left: 0, right: 8, top: 12, bottom: 0 }} accessibilityLayer><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={35} tickMargin={12} /><YAxis width={38} tickLine={false} axisLine={false} allowDecimals={false} /><ChartTooltip content={<ChartTooltipContent />} /><Area type="monotone" dataKey="visits" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.10} strokeWidth={2.5} isAnimationActive={false} /></AreaChart></ChartContainer> : <p className="owner-chart-empty">Nenhum acesso registrado no período.</p>}
      </section>
      <section className="owner-function-ranking min-w-0">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div className="min-w-0"><p className="owner-eyebrow">Distribuição · 30 dias</p><h2>Funções mais acessadas</h2></div><Button variant="ghost" size="icon" title="Análises de uso" aria-label="Análises de uso" onClick={() => onSection("usage")}><ArrowUpRight className="h-4 w-4" /></Button></header>
        <ol className="mt-5 space-y-5">{ranking.map((row, index) => <li key={row.area} className="owner-ranked-function"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm"><span className="min-w-0 font-semibold">{ADMIN_AREAS.find((area) => area.id === row.area)?.label ?? row.area}</span><strong className="tabular-nums">{row.visits.toLocaleString("pt-BR")}</strong></div><progress value={row.visits} max={max} className="mt-2 h-1.5 w-full" data-tone={index % 5} aria-label={`Acessos de ${row.area}`} /><p className="mt-1 text-xs text-muted-foreground">{row.users} usuários</p></li>)}</ol>
        {!ranking.length && <p className="owner-chart-empty">Nenhuma função acessada no período.</p>}
      </section>
    </div>
    <div className="owner-bottom-grid border-t pt-6">
      <section className="min-w-0"><header className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><div><p className="owner-eyebrow">Operação</p><h2>Últimos usuários ativos</h2></div><Button size="sm" variant="ghost" onClick={() => onSection("accounts")}>Ver contas<ArrowUpRight className="h-4 w-4" /></Button></header>{recent.map((account) => <div key={account.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold" title={account.email ?? ""}>{account.email ?? "Sem e-mail"}</p><p className="mt-1 text-xs text-muted-foreground">{account.customers ?? 0} clientes · {account.devices ?? 0} TVs</p></div><span className="text-right text-xs text-muted-foreground">{account.last_used_at ? new Date(account.last_used_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "—"}</span></div>)}{!recent.length && <p className="py-6 text-sm text-muted-foreground">Nenhuma atividade registrada.</p>}</section>
      <section className="min-w-0"><p className="owner-eyebrow">Acompanhamento</p><h2 className="mb-3">Central de atenção</h2>{[{ label: "WhatsApp não confirmado", value: data.accounts.filter((a) => !a.phoneVerified).length, icon: ShieldCheck, section: "accounts" }, { label: "Comunicados publicados", value: data.notices.filter((n) => n.published).length, icon: Megaphone, section: "notices" }, { label: "Permissões individuais", value: data.permissions.length, icon: SlidersHorizontal, section: "accounts" }].map((item) => <Button key={item.label} variant="ghost" className="owner-attention-action h-auto w-full justify-start gap-3 border-b px-0 py-4" onClick={() => onSection(item.section === "notices" ? "notices" : "accounts")}><item.icon className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 whitespace-normal text-left text-xs">{item.label}</span><strong className="text-lg tabular-nums">{item.value}</strong><ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /></Button>)}</section>
    </div>
  </div>;
}
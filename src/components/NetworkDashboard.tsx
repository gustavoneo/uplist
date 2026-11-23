import { ArrowUpRight, ShieldCheck, Coins, Users, Handshake, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CreditPerformance } from "@/components/CreditPerformance";
import { ResaleCharts } from "@/components/ResaleCharts";
import { MasterOverview } from "@/components/MasterOverview";
import { Stat, fmtDate } from "@/components/ResellerUI";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";
import { effectiveStatus } from "@/lib/reseller";
import type { getOwnerResellers } from "@/lib/reseller.functions";

type NetworkData = Awaited<ReturnType<typeof getOwnerResellers>>;
export function NetworkDashboard({ data, onSection, onAccounts }: { data: NetworkData; onSection: (view: string) => void; onAccounts: (status: string) => void }) {
  const direct = data.masters.filter((m) => !m.parentMasterId);
  const ranked = [...data.masters].sort((a, b) => b.resellers - a.resellers).slice(0, 5);
  const largest = Math.max(1, ...ranked.map((m) => m.resellers));
  const paid = data.orders.filter((o) => o.status === "paid");
  return <div className="network-dashboard space-y-7">
    <div className="network-kpis grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Stat label="Masters ativos" value={direct.filter((m) => m.status === "active").length} icon={ShieldCheck} hint={`${direct.length} Masters na rede`} />
      <Stat label="Clientes da rede" value={data.accounts.length} icon={Users} hint={`${data.accounts.filter((a) => effectiveStatus(a.status, a.validUntil) === "active").length} ativos · ${data.accounts.filter((a) => a.status === "trial").length} em teste`} />
      <Stat label="Sub-revendas" value={data.masters.filter((m) => m.parentMasterId).length} icon={Handshake} hint="Vinculadas aos Masters" />
      <Stat label="Créditos em circulação" value={data.masters.reduce((sum, m) => sum + m.balance, 0)} icon={Coins} hint="Saldo atual das carteiras" />
    </div>
    <div className="network-chart-grid grid min-w-0 gap-7"><CreditPerformance rows={data.transactions} /><div className="network-plan-section min-w-0"><ResaleCharts accounts={data.accounts} initialView="donut" onAccounts={onAccounts} /></div></div>
    <div className="network-detail-grid grid min-w-0 gap-7 lg:grid-cols-2">
      <section className="network-ranking min-w-0"><header className="mb-4 flex items-center justify-between gap-2"><div><p className="dashboard-kicker">Carteira comercial</p><h2>Masters por clientes</h2></div><Button variant="ghost" size="icon" title="Ver Masters" aria-label="Ver Masters" onClick={() => onSection("masters")}><ArrowUpRight className="h-4 w-4" /></Button></header>
        {ranked.map((master, index) => <div key={master.id} className="network-rank-row flex items-center gap-3 border-b py-3"><span className="w-5 shrink-0 text-xs font-bold text-muted-foreground">{String(index + 1).padStart(2, "0")}</span><span className="network-avatar grid h-9 w-9 shrink-0 place-items-center rounded-md text-sm font-bold">{(master.name || master.email || "M").slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-bold" title={master.name || master.email || "Master"}>{master.name || master.email || "Master"}</p><strong className="text-sm tabular-nums">{master.resellers}</strong></div><progress value={master.resellers} max={largest} aria-label={`Clientes de ${master.name || master.email || "Master"}`} className="mt-2 h-1.5 w-full" /></div></div>)}
        {!ranked.length && <p className="py-8 text-sm text-muted-foreground">Nenhum Master cadastrado.</p>}
      </section>
      <section className="network-orders min-w-0"><header className="mb-4 flex items-center justify-between gap-2"><div><p className="dashboard-kicker">Histórico disponível</p><h2>Compras de créditos</h2></div><Button variant="ghost" size="icon" title="Ver compras" aria-label="Ver compras" onClick={() => onSection("orders")}><ArrowUpRight className="h-4 w-4" /></Button></header>
        <div className="network-paid-summary flex flex-wrap items-baseline justify-between gap-2 border-b pb-4"><div><p className="mb-1 text-xs text-muted-foreground">Total pago nos pedidos disponíveis</p><strong className="text-2xl tabular-nums">{formatCreditPrice(paid.reduce((sum, order) => sum + order.amount_cents, 0))}</strong></div><span className="text-xs text-muted-foreground">{paid.reduce((sum, order) => sum + order.credits_count, 0)} créditos confirmados</span></div>
        {data.orders.slice(0, 4).map((order) => <div key={order.id} className="flex min-w-0 items-center gap-3 border-b py-3"><span className="network-avatar grid h-9 w-9 shrink-0 place-items-center rounded-md"><Coins className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{order.masterEmail || "Master"}</p><p className="mt-1 text-xs text-muted-foreground">{order.credits_count} créditos · {fmtDate(order.created_at)}</p></div><div className="text-right"><strong className="block text-sm tabular-nums">{formatCreditPrice(order.amount_cents)}</strong><span className="text-xs text-muted-foreground">{order.status === "paid" ? "Pago" : order.status === "pending" ? "Pendente" : "Cancelado"}</span></div></div>)}
        {!data.orders.length && <p className="py-8 text-sm text-muted-foreground">Nenhuma compra registrada.</p>}
      </section>
    </div>
    <section className="network-attention"><div className="mb-4 flex items-center gap-2"><CalendarClock className="h-4 w-4 text-primary" /><h2>Acompanhamento de clientes</h2></div><MasterOverview accounts={data.accounts} orders={data.orders} attentionOnly onAccounts={onAccounts} onOrders={() => onSection("orders")} /></section>
  </div>;
}
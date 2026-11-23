import { ArrowUpRight, CalendarClock, Clock, Coins, FlaskConical, Users } from "lucide-react";
import { activeTrials, reminderKind } from "@/lib/billing-reminders";
import { BillingReminderButton } from "./BillingReminderButton";
import { Button } from "@/components/ui/button";
import { effectiveStatus } from "@/lib/reseller";
import { expiresSoon } from "@/lib/dashboard-directory";
import { fmtDate } from "./ResellerUI";
import { ResaleCharts } from "./ResaleCharts";
import { formatCreditPrice } from "./CreditPurchaseOptions";

type Account = { id: string; name?: string | null; email: string | null; phone?: string | null; plan: string; status: string; validUntil: string | null; trialOnly?: boolean };
const when = (iso: string | null) => { if (!iso) return "—"; const k = reminderKind(iso); const h = new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); return k === "today" ? `Termina hoje às ${h}` : k === "tomorrow" ? `Termina amanhã às ${h}` : `Termina em ${fmtDate(iso)}`; };
type Order = { status: string; amount_cents: number; credits_count: number };
export function MasterOverview({ accounts, orders, onAccounts, onOrders, attentionOnly = false }: { accounts: Account[]; orders: Order[]; onAccounts: (status: string) => void; onOrders: () => void; attentionOnly?: boolean }) {
  const groups = [
    { title: "Clientes em teste", status: "trial", icon: FlaskConical, empty: "Nenhum cliente em teste agora.", rows: activeTrials(accounts) },
    { title: "Aguardando ativação", status: "pending", icon: Clock, empty: "Nenhuma ativação pendente.", rows: accounts.filter(a => effectiveStatus(a.status, a.validUntil) === "pending") },
    { title: "Clientes vencidos", status: "expired", icon: Users, empty: "Nenhum cliente vencido.", rows: accounts.filter(a => effectiveStatus(a.status, a.validUntil) === "expired").sort((a,b) => (b.validUntil ?? "").localeCompare(a.validUntil ?? "")) },
    { title: "Próximos vencimentos", status: "due", icon: CalendarClock, empty: "Nenhum vencimento (planos ou testes) nos próximos 7 dias.", rows: accounts.filter(a => expiresSoon(a.status, a.validUntil)).sort((a,b) => (a.validUntil ?? "").localeCompare(b.validUntil ?? "")) },
  ];
  const paid = orders.filter(o => o.status === "paid");
  const pending = orders.filter(o => o.status === "pending");
  return <div className="master-overview space-y-5">
    <div className="master-attention-grid">{groups.map(group => <article className="master-attention-item" key={group.status}>
      <header><span className="master-icon-tile"><group.icon className="h-4 w-4" /></span><h2>{group.title}</h2><strong className="master-count">{group.rows.length}</strong></header>
      <div className="master-attention-list">{group.rows.slice(0,4).map(a => <div className="flex min-w-0 items-center gap-3 py-3" key={a.id}><span className="master-client-initial">{(a.name || a.email || "C").slice(0,1).toUpperCase()}</span><div className="min-w-0"><p className="truncate text-sm font-bold">{a.name || a.email || "Cliente"}</p><p className="mt-1 text-xs text-muted-foreground">{group.status === "pending" ? "Sem plano ativado" : a.status === "trial" ? when(a.validUntil) : `${a.trialOnly ? "Teste" : "Vencimento"} · ${fmtDate(a.validUntil)}`}</p></div><div className="ml-auto shrink-0"><BillingReminderButton account={a} compact /></div></div>)}{!group.rows.length && <p className="py-8 text-center text-xs text-muted-foreground">{group.empty}</p>}</div>
      <footer><span className="text-xs text-muted-foreground">{group.rows.length ? `${Math.min(4,group.rows.length)} de ${group.rows.length} clientes` : "Tudo em dia"}</span><Button variant="ghost" size="sm" onClick={() => onAccounts(group.status)}>Ver clientes<ArrowUpRight className="h-3 w-3" /></Button></footer>
    </article>)}</div>
    {!attentionOnly && <div className="master-insights-grid">
      <section className="master-plan-insight min-w-0"><ResaleCharts accounts={accounts} onAccounts={onAccounts} /></section>
      <section className="master-commerce-insight"><div className="flex items-center gap-2"><Coins className="h-4 w-4 text-primary" /><h2>Compras de créditos</h2></div><p className="mt-1 text-xs text-muted-foreground">Histórico disponível</p><p className="mt-6 text-sm text-muted-foreground">Volume confirmado</p><strong className="mt-1 block break-words text-3xl tabular-nums">{formatCreditPrice(paid.reduce((sum,o) => sum+o.amount_cents,0))}</strong><dl className="mt-6 space-y-4 border-t pt-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Créditos comprados</dt><dd className="font-bold">{paid.reduce((sum,o) => sum+o.credits_count,0).toLocaleString("pt-BR")}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted-foreground">Pedidos pendentes</dt><dd className="font-bold">{pending.length}</dd></div><div className="flex flex-wrap justify-between gap-3"><dt className="text-muted-foreground">Valor pendente</dt><dd className="font-bold">{formatCreditPrice(pending.reduce((sum,o) => sum+o.amount_cents,0))}</dd></div></dl><Button variant="outline" className="mt-6 w-full" onClick={onOrders}>Ver pedidos<ArrowUpRight className="h-4 w-4" /></Button></section>
    </div>}
  </div>;
}
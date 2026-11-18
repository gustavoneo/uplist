import { ArrowUpRight, CalendarClock, Clock, Coins, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { effectiveStatus, RESELLER_PLANS } from "@/lib/reseller";
import { expiresSoon } from "@/lib/dashboard-directory";
import { fmtDate } from "@/components/ResellerUI";
import { DashboardActivity } from "@/components/DashboardActivity";

export function CommercialOverview({
  accounts,
  orders,
  onAccounts,
  onOrders,
  presentation = "default",
}: {
  accounts: {
    id: string;
    email: string | null;
    name?: string | null;
    plan: string;
    status: string;
    validUntil: string | null;
  }[];
  orders: { status: string; amount_cents: number; credits_count: number; created_at?: string }[];
  onAccounts: (status: string) => void;
  onOrders: () => void;
  presentation?: "default" | "resale";
}) {
  const pending = accounts.filter((a) => effectiveStatus(a.status, a.validUntil) === "pending");
  const expired = accounts.filter((a) => effectiveStatus(a.status, a.validUntil) === "expired");
  const due = accounts
    .filter((a) => expiresSoon(a.status, a.validUntil))
    .sort((a, b) => (a.validUntil ?? "").localeCompare(b.validUntil ?? ""));
  const unpaid = orders.filter((o) => o.status === "pending");
  const paid = orders.filter((o) => o.status === "paid");
  return (
    <div className="commercial-overview space-y-6">
      <div className="dashboard-finance-layout">
        <section className="dashboard-finance">
          <p className="dashboard-kicker">Compras de créditos · histórico disponível</p>
          <h2>Volume confirmado</h2>
          <p className="dashboard-finance-value">
            {(paid.reduce((sum, order) => sum + order.amount_cents, 0) / 100).toLocaleString(
              "pt-BR",
              { style: "currency", currency: "BRL" },
            )}
          </p>
          <div className="dashboard-finance-details">
            <div>
              <span>Créditos comprados</span>
              <strong>
                {paid.reduce((sum, order) => sum + order.credits_count, 0).toLocaleString("pt-BR")}
              </strong>
            </div>
            <div>
              <span>Pedidos aguardando</span>
              <strong>{unpaid.length}</strong>
            </div>
          </div>
        </section>
        {presentation === "resale" ? <section className="resale-plan-ranking min-w-0">
          <p className="dashboard-kicker">Carteira de clientes</p>
          <h2>Planos na sua rede</h2>
          {RESELLER_PLANS.map((plan, index) => {
            const count = accounts.filter((a) => a.plan === plan.id && !!a.validUntil).length;
            return <div key={plan.id} className="resale-plan-row" data-tone={index}>
              <div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold">{plan.label}</span><strong className="tabular-nums">{count} clientes</strong></div>
              <progress aria-label={`Clientes no plano ${plan.label}`} value={count} max={Math.max(1, accounts.length)} className="mt-3 h-2 w-full" />
            </div>;
          })}
          <p className="mt-4 text-xs text-muted-foreground">{accounts.filter((a) => !a.validUntil).length} clientes aguardando o primeiro plano</p>
        </section> : <DashboardActivity
          title="Pedidos de créditos"
          entries={orders.flatMap((order) =>
            order.created_at ? [{ date: order.created_at }] : [],
          )}
        />}
      </div>
      <section className="dashboard-attention border-y py-5">
        <h2 className="mb-4 text-lg font-bold">Precisa de atenção</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Aguardando ativação",
              value: pending.length,
              icon: Clock,
              action: () => onAccounts("pending"),
              tone: "text-warning",
            },
            {
              label: "Vencem em até 7 dias",
              value: due.length,
              icon: CalendarClock,
              action: () => onAccounts("due"),
              tone: "text-primary",
            },
            {
              label: "Clientes vencidos",
              value: expired.length,
              icon: Users,
              action: () => onAccounts("expired"),
              tone: "text-destructive",
            },
            {
              label: "Pedidos de créditos pendentes",
              value: unpaid.length,
              icon: Coins,
              action: onOrders,
              tone: "text-warning",
            },
          ].map((item) => (
            <Button
              key={item.label}
              variant="ghost"
              className="h-auto justify-between gap-3 rounded-md border px-4 py-4 text-left"
              onClick={item.action}
            >
              <div className="flex min-w-0 items-center gap-3">
                <item.icon className={`h-5 w-5 shrink-0 ${item.tone}`} />
                <div className="min-w-0">
                  <p className="text-2xl font-bold tabular-nums">{item.value}</p>
                  <p className="whitespace-normal text-xs text-muted-foreground">{item.label}</p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Button>
          ))}
        </div>
      </section>
      <div className="grid gap-6 xl:grid-cols-3">
        {presentation !== "resale" && <section className="min-w-0">
          <h2 className="mb-4 text-lg font-bold">Clientes por plano</h2>
          {RESELLER_PLANS.map((plan) => {
            const count = accounts.filter((a) => a.plan === plan.id && !!a.validUntil).length;
            return (
              <div key={plan.id} className="mb-4">
                <div className="mb-2 flex justify-between text-sm">
                  <span>{plan.label}</span>
                  <strong>{count}</strong>
                </div>
                <progress
                  className="h-2 w-full accent-primary"
                  value={count}
                  max={Math.max(1, accounts.length)}
                />
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">
            {accounts.filter((a) => !a.validUntil).length} sem plano ativado
          </p>
        </section>}
        <section className="min-w-0 border-t pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
          <h2 className="mb-4 text-lg font-bold">Próximos vencimentos</h2>
          {due.slice(0, 5).map((a) => (
            <div key={a.id} className="flex justify-between gap-3 border-b py-3 text-sm">
              <span className="min-w-0 break-all">{a.name || a.email || "Cliente"}</span>
              <span className="shrink-0 text-muted-foreground">{fmtDate(a.validUntil)}</span>
            </div>
          ))}
          {!due.length && (
            <p className="text-sm text-muted-foreground">Nenhum vencimento nos próximos 7 dias.</p>
          )}
        </section>
        <section className="min-w-0 border-t pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
          <h2 className="mb-4 text-lg font-bold">Compras de créditos</h2>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Pedidos pagos · histórico disponível</dt>
              <dd className="mt-1 break-words text-2xl font-bold text-success">
                {(paid.reduce((sum, o) => sum + o.amount_cents, 0) / 100).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t pt-3">
              <dt className="text-muted-foreground">Créditos comprados</dt>
              <dd className="font-semibold">{paid.reduce((sum, o) => sum + o.credits_count, 0)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted-foreground">Valor pendente</dt>
              <dd className="font-semibold">
                {(unpaid.reduce((sum, o) => sum + o.amount_cents, 0) / 100).toLocaleString(
                  "pt-BR",
                  { style: "currency", currency: "BRL" },
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

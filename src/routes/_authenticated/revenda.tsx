import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock,
  Coins,
  Handshake,
  Mail,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  X,
  Zap,
  Link2,
  LayoutDashboard,
  ReceiptText,
  Trash2,
  Loader2,
  Settings2,
} from "lucide-react";
import { ResellerRegistrationLinks } from "@/components/ResellerRegistrationLinks";
import { MasterReferralLink } from "@/components/MasterReferralLink";
import { SubMasterCredits, ParentMasterNotice, useParentMaster } from "@/components/SubMasterCredits";
import { CreditPurchaseOptions, formatCreditPrice } from "@/components/CreditPurchaseOptions";
import { MasterPixSettings } from "@/components/MasterPixSettings";
import { MasterWhatsappSettings } from "@/components/MasterWhatsappSettings";
import { WhatsappMessageSettings } from "@/components/WhatsappMessageSettings";
import { CreditPixDialog } from "@/components/CreditPixDialog";
import { createCreditPix, resumeCreditPix } from "@/lib/mercado-pago.functions";
import type { PixCheckout } from "@/lib/mercado-pago";
import { ResellerPlanSummary } from "@/components/ResellerPlanSummary";
import { maskVerificationPhone } from "@/lib/phone-verification";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, fmtDate, Stat, Statement, StatusBadge } from "@/components/ResellerUI";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import {
  activateReseller,
  cancelResellerInvite,
  getMasterPanel,
  getMyResellerAccount,
  getResellerProfile,
  listResellerInvites,
  respondResellerInvite,
  sendResellerInvite,
  requestMasterCredits,
} from "@/lib/reseller.functions";
import {
  planChangePreview,
  effectiveStatus,
  planCredits,
  planLabel,
  RESELLER_PLANS,
  creditOrderCents,
  creditDiscountPercent,
  type ResellerPlan,
} from "@/lib/reseller";
import { planFor } from "@/lib/license-plans";
import { useRenewalsEnabled } from "@/components/RenewalsAvailability";
import { ResellerContactDialog } from "@/components/ResellerContactDialog";
import { editResellerClientContact, removeResellerClient } from "@/lib/reseller.functions";
import type { ResellerContact } from "@/lib/reseller-contact";

export const Route = createFileRoute("/_authenticated/revenda")({
  head: () => ({
    meta: [
      { title: "Revenda — UpList" },
      {
        name: "description",
        content: "Painel de revenda do UpList: revendedores, convites, créditos e extrato.",
      },
      { property: "og:title", content: "Revenda — UpList" },
      { property: "og:description", content: "Gerencie sua rede de revenda UpList." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ResalePage,
});

import { MasterOverview } from "@/components/MasterOverview";
import { BillingReminderButton } from "@/components/BillingReminderButton";
import { CreditPerformance } from "@/components/CreditPerformance";
import {
  ACCOUNT_FILTERS,
  ORDER_FILTERS,
  DirectoryToolbar,
  DirectoryPagination,
  useDashboardDirectory,
} from "@/components/DashboardDirectory";
import { expiresSoon } from "@/lib/dashboard-directory";
import { OPERATION_LABEL } from "@/lib/reseller";

function useRun(keys: unknown[][]) {
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = async (op: () => Promise<unknown>, ok: string) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      await op();
      await Promise.all(keys.map((queryKey) => cache.invalidateQueries({ queryKey })));
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}

function ResalePage() {
  const { user } = Route.useRouteContext();
  const read = useServerFn(getResellerProfile);
  const q = useQuery({ queryKey: ["reseller-profile", user.id], queryFn: () => read() });
  if (q.isPending) return <p className="py-12 text-muted-foreground">Carregando revenda…</p>;
  if (q.isError || !q.data)
    return (
      <div className="space-y-4">
        <p role="alert">Não foi possível carregar a revenda.</p>
        <Button onClick={() => q.refetch()}>Tentar novamente</Button>
      </div>
    );
  if (q.data.master) return <MasterPanel userId={user.id} />;
  if (q.data.reseller) return <Navigate to="/" replace />;
  return <ResellerArea userId={user.id} owner={q.data.owner} />;
}

type Account = {
  id: string;
  name?: string | null;
  email: string | null;
  plan: string;
  status: string;
  validUntil: string | null;
};

function MasterPanel({ userId }: { userId: string }) {
  const renewalsEnabled = useRenewalsEnabled();
  const read = useServerFn(getMasterPanel);
  const readInvites = useServerFn(listResellerInvites);
  const activate = useServerFn(activateReseller);
  const send = useServerFn(sendResellerInvite);
  const cancel = useServerFn(cancelResellerInvite);
  const request = useServerFn(createCreditPix);
  const resumePix = useServerFn(resumeCreditPix);
  const [pix, setPix] = useState<PixCheckout | null>(null);
  const editContact = useServerFn(editResellerClientContact);
  const removeClient = useServerFn(removeResellerClient);
  const [removing, setRemoving] = useState<Account | null>(null);
  const cache = useQueryClient();
  const [editing, setEditing] = useState<ResellerContact | null>(null);
  const panelKey = ["master-panel", userId];
  const invitesKey = ["reseller-invites", userId];
  const q = useQuery({ queryKey: panelKey, queryFn: () => read() });
  const parentQ = useParentMaster(userId);
  const inv = useQuery({ queryKey: invitesKey, queryFn: () => readInvites() });
  const { busy, run } = useRun([panelKey, invitesKey, ["master-referrals", userId]]);
  const [email, setEmail] = useState("");
  const [tab, setTab] = useState("overview");
  const accountsDirectory = useDashboardDirectory();
  const txDirectory = useDashboardDirectory();
  const ordersDirectory = useDashboardDirectory();
  const invitesDirectory = useDashboardDirectory();
  const [confirm, setConfirm] = useState<{
    account: Account;
    plan: ResellerPlan;
    requestId: string;
  } | null>(null);
  const [purchase, setPurchase] = useState<{ credits: number; requestId: string } | null>(null);
  if (q.isPending) return <p className="py-12 text-muted-foreground">Carregando revenda…</p>;
  if (q.isError || !q.data)
    return (
      <div className="space-y-4">
        <p role="alert">
          {q.error instanceof Error ? q.error.message : "Não foi possível carregar."}
        </p>
        <Button onClick={() => q.refetch()}>Tentar novamente</Button>
      </div>
    );
  const d = q.data;
  const suspended = d.status !== "active";
  const withStatus = d.accounts.map((a) => ({
    ...a,
    effective: effectiveStatus(a.status, a.validUntil),
  }));
  const count = (s: string) => withStatus.filter((a) => a.effective === s).length;
  const preview = confirm ? planChangePreview(d.balance, confirm.plan, confirm.account) : null;
  const accountsResult = accountsDirectory.apply(withStatus, (a) => ({
    text: `${a.name ?? ""} ${a.email ?? ""} ${a.phone ?? ""} ${a.responsibleName ?? ""}`,
    status: a.effective,
    plan: a.validUntil && !a.trialOnly ? a.plan : "unassigned",
    date: a.validUntil,
    due: expiresSoon(a.effective, a.validUntil),
  }));
  const txResult = txDirectory.apply(d.transactions, (t) => ({
    text: `${t.description ?? ""} ${OPERATION_LABEL[t.operation] ?? t.operation}`,
    status: t.operation,
    date: t.created_at,
    value: Math.abs(t.amount),
  }));
  const ordersResult = ordersDirectory.apply(d.orders, (o) => ({
    text: `${o.credits_count}`,
    status: o.status,
    date: o.created_at,
    value: o.credits_count,
  }));
  const invitesResult = invitesDirectory.apply(inv.data?.sent ?? [], (i) => ({
    text: i.invitee_email ?? "",
    status: i.status,
    date: i.created_at,
  }));

  return (
    <div className="dashboard-workspace resale-workspace master-workspace master-refresh min-w-0 space-y-7">
      <header className="flex flex-col justify-between gap-5 border-b pb-6 sm:flex-row sm:items-center">
        <div className="dashboard-brand flex min-w-0 items-center gap-3 sm:gap-4">
          <img src={iconAsset.url} alt="UpLIST" className="h-10 w-auto shrink-0 sm:h-12" />
          <div className="min-w-0">
            <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
              Área do Master
            </p>
            <h1 className="text-2xl font-bold sm:text-3xl">UpLIST Revenda</h1>
            <p className="mt-1 text-sm text-muted-foreground">Seus clientes e Sub-revendas</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Atualizar painel de revenda"
            title="Atualizar dados"
            disabled={q.isFetching || inv.isFetching}
            onClick={() => {
              void q.refetch();
              void inv.refetch();
            }}
          >
            <RefreshCw
              className={`h-4 w-4 ${q.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
            />
          </Button>
          <Button disabled={suspended} onClick={() => setTab("invites")}>
            <Link2 className="h-4 w-4" />
            Convidar cliente
          </Button>
        </div>
      </header>
      {suspended && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          Sua conta Master está suspensa. Você pode consultar seus dados, mas não pode convidar nem
          ativar clientes.
        </div>
      )}
      {!suspended && d.balance < 3 && (
        <div role="status" className="master-balance-notice flex flex-wrap items-center justify-between gap-3 border-l-4 border-primary bg-muted p-4 text-sm">
          <span>
          {d.balance === 0
            ? "Sem créditos para ativações ou renovações. Sua área comercial continua disponível."
            : `Saldo baixo: ${d.balance} crédito(s). Solicite créditos para continuar comercializando todos os planos.`}</span>
          <Button size="sm" variant="outline" onClick={() => setTab("wallet")}><Coins className="h-4 w-4" />Comprar créditos</Button>
        </div>
      )}
      <Tabs value={tab} onValueChange={setTab} className="dashboard-tabs min-w-0">
        <TabsList className="master-tabs grid h-auto w-full grid-cols-3 gap-1 rounded-lg border bg-muted p-1 lg:grid-cols-7 sm:p-2">
          <TabsTrigger
            value="overview"
            className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <LayoutDashboard className="h-4 w-4" />
            Visão geral
          </TabsTrigger>
          <TabsTrigger
            value="resellers"
            className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <Users className="h-4 w-4" />
            Clientes
          </TabsTrigger>
          <TabsTrigger
            value="invites"
            className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <Link2 className="h-4 w-4" />
            Convites
          </TabsTrigger>
          <TabsTrigger
            value="wallet"
            className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <Coins className="h-4 w-4" />
            Créditos
          </TabsTrigger>
          <TabsTrigger
            value="statement"
            className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <ReceiptText className="h-4 w-4" />
            Extrato
          </TabsTrigger>
          {parentQ.isSuccess && !parentQ.data && (
            <TabsTrigger value="subs" className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm">
              <Users className="h-4 w-4" />
              Sub-revendas
            </TabsTrigger>
          )}
          <TabsTrigger value="settings" className="min-w-0 flex-col gap-1 px-1 py-3 text-xs sm:flex-row sm:gap-2 sm:text-sm">
            <Settings2 className="h-4 w-4" />
            Configurações
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-6 pt-4">
          <section className="master-welcome flex flex-wrap items-center justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-primary">Painel do Master</p><h2>Sua operação, em um só lugar</h2><p className="mt-2 text-sm text-muted-foreground">Clientes, ativações e créditos da sua rede UpLIST.</p></div><div className="flex flex-wrap gap-2"><Button disabled={suspended} onClick={() => setTab("invites")}><Link2 className="h-4 w-4" />Convidar cliente</Button><Button variant="outline" onClick={() => setTab("wallet")}><Coins className="h-4 w-4" />Comprar créditos</Button></div></section>
          <div className="dashboard-metrics grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Saldo de créditos" value={d.balance} icon={Coins} />
            <Stat label="Clientes" value={d.accounts.length} icon={Users} />
            <Stat label="Ativos" value={count("active")} icon={ShieldCheck} />
            <Stat label="Em teste" value={count("trial")} icon={Zap} hint="Teste de 3 dias" />
            <Stat label="Pendentes" value={count("pending")} icon={Clock} />
            <Stat label="Vencidos" value={count("expired")} icon={CalendarClock} />
          </div>
          <MasterOverview
            accounts={d.accounts}
            orders={d.orders}
            onAccounts={(status) => {
              accountsDirectory.reset();
              accountsDirectory.change("status", status);
              setTab("resellers");
            }}
            onOrders={() => {
              ordersDirectory.reset();
              ordersDirectory.change("status", "pending");
              setTab("wallet");
            }}
          />
          <CreditPerformance rows={d.transactions} />
          <div className="master-bottom-grid grid gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
            <section className="master-recent min-w-0">
              <h2 className="mb-3 text-lg font-bold">Últimas movimentações</h2>
              <Statement rows={d.transactions.slice(0, 8)} />
            </section>
            <section className="space-y-4 border-t pt-5 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
              <h2 className="text-lg font-bold">Sua rede</h2>
              <div
                className="flex h-3 overflow-hidden rounded-full bg-muted"
                aria-label={`${count("active")} clientes ativos de ${d.accounts.length}`}
              >
                <div
                  className="bg-success"
                  style={{
                    width: `${d.accounts.length ? (count("active") / d.accounts.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Ativos</span>
                <strong>
                  {count("active")} / {d.accounts.length}
                </strong>
              </div>
              <div className="border-t pt-4">
                <p className="text-sm text-muted-foreground">Aguardando ativação</p>
                <p className="mt-1 text-3xl font-bold tabular-nums">{count("pending")}</p>
              </div>
              <Button variant="outline" onClick={() => setTab("resellers")} className="w-full">
                <Users className="h-4 w-4" />
                Ver clientes
              </Button>
            </section>
          </div>
        </TabsContent>
        <TabsContent value="resellers" className="space-y-5 pt-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <h2 className="text-lg font-bold">
              Clientes <span className="text-muted-foreground">({d.accounts.length})</span>
            </h2>
          </div>
          <DirectoryToolbar
            directory={accountsDirectory}
            label="clientes"
            total={accountsResult.total}
            statuses={ACCOUNT_FILTERS}
            plans={[
              ...RESELLER_PLANS.map((p) => ({ value: p.id, label: p.label })),
              { value: "unassigned", label: "Sem plano ativado" },
            ]}
          />
          {accountsResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">Cliente</th>
                    <th className="py-3 pr-4">Plano</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Vencimento</th>
                    <th className="py-3 pr-4 text-right">Créditos</th>
                    <th className="py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsResult.rows.map((a) => (
                    <tr key={a.id} className="border-b hover:bg-muted/50">
                      <td data-label="Cliente" className="max-w-64 break-words py-4 pr-4">
                        <p className="font-semibold">{a.name ?? a.email ?? "—"}</p>
                        {a.name && <p className="mt-1 text-xs text-muted-foreground">{a.email}</p>}
                        {a.readOnly && <p className="mt-1 text-xs text-primary">Sub-revenda: {a.responsibleName}</p>}
                        {a.phone && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {maskVerificationPhone(a.phone)}
                          </p>
                        )}
                      </td>
                      <td data-label="Plano" className="py-3 pr-4">
                        {a.trialOnly ? (a.effective === "trial" ? "Em teste (3 dias)" : "Teste encerrado") : a.validUntil ? planLabel(a.plan) : "A definir"}
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        <StatusBadge status={a.effective} />
                      </td>
                      <td data-label="Vencimento" className="py-3 pr-4">
                        {a.trialOnly && <span className="block text-xs text-muted-foreground">Fim do teste</span>}
                        {fmtDate(a.validUntil)}
                        <div className="mt-1"><BillingReminderButton account={{ ...a, status: a.effective }} compact /></div>
                      </td>
                      <td data-label="Créditos" className="py-3 pr-4 text-right tabular-nums">
                        {planCredits(a.plan)}
                      </td>
                      <td data-label="Ação" className="py-3 text-right">
                        {a.readOnly ? <span className="text-xs text-muted-foreground">Consulta</span> : <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                          <Button
                            size="icon"
                            variant="outline"
                            disabled={busy || suspended}
                            title="Editar cliente"
                            aria-label={`Editar cliente ${a.email ?? a.id}`}
                            onClick={() => setEditing(a)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="outline" className="text-destructive" disabled={busy || suspended} title="Excluir cliente" aria-label={`Excluir cliente ${a.email ?? a.id}`} onClick={() => setRemoving(a)}><Trash2 className="h-4 w-4" /></Button>
                          <Button
                            size="sm"
                            disabled={busy || suspended || !renewalsEnabled || a.status === "suspended"}
                            onClick={() =>
                              setConfirm({
                                account: a,
                                plan: a.plan as ResellerPlan,
                                requestId: crypto.randomUUID(),
                              })
                            }
                          >
                            {a.validUntil && !a.trialOnly ? (
                              <>
                                <RefreshCw className="mr-1 h-4 w-4" />
                                Renovar
                              </>
                            ) : (
                              <>
                                <Zap className="mr-1 h-4 w-4" />
                                Ativar plano
                              </>
                            )}
                          </Button>
                        </div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nenhum cliente encontrado.</Empty>
          )}
          <DirectoryPagination result={accountsResult} directory={accountsDirectory} />
        </TabsContent>
        <TabsContent value="invites" className="space-y-4 pt-4">
          {!suspended && <MasterReferralLink userId={userId} />}
          <ResellerRegistrationLinks userId={userId} suspended={suspended} />
          <h2 className="pt-2 text-lg font-bold">Convidar conta existente</h2>
          <form
            className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => send({ data: { email } }), "Convite enviado.")) setEmail("");
            }}
          >
            <div className="min-w-0 flex-1">
              <label htmlFor="invite-email" className="mb-2 block text-sm font-medium">
                E-mail da conta UpList do cliente
              </label>
              <Input
                id="invite-email"
                type="email"
                required
                disabled={busy || suspended}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@exemplo.com"
              />
            </div>
            <Button type="submit" disabled={busy || suspended}>
              <Send className="mr-2 h-4 w-4" />
              Enviar convite
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            O cliente precisa aceitar o convite dentro do UpList. Convites expiram em 7 dias.
          </p>
          <DirectoryToolbar
            directory={invitesDirectory}
            label="convites"
            total={invitesResult.total}
            statuses={[
              { value: "pending", label: "Pendentes" },
              { value: "accepted", label: "Aceitos" },
              { value: "cancelled", label: "Cancelados" },
              { value: "expired", label: "Expirados" },
            ]}
            period
          />
          {invitesResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">E-mail</th>
                    <th className="py-3 pr-4">Enviado</th>
                    <th className="py-3 pr-4">Expira</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {invitesResult.rows.map((i) => (
                    <tr key={i.id} className="border-b">
                      <td data-label="E-mail" className="max-w-64 break-words py-3 pr-4">
                        <Mail className="mr-1 inline h-4 w-4 text-muted-foreground" />
                        {i.invitee_email ?? "—"}
                      </td>
                      <td data-label="Enviado" className="py-3 pr-4">
                        {fmtDate(i.created_at)}
                      </td>
                      <td data-label="Expira" className="py-3 pr-4">
                        {fmtDate(i.expires_at)}
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        <StatusBadge status={i.status} />
                      </td>
                      <td data-label="Ação" className="py-3 text-right">
                        {i.status === "pending" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || suspended}
                            onClick={() =>
                              run(() => cancel({ data: { inviteId: i.id } }), "Convite cancelado.")
                            }
                          >
                            <X className="mr-1 h-4 w-4" />
                            Cancelar
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>{inv.isPending ? "Carregando convites…" : "Nenhum convite encontrado."}</Empty>
          )}
          <DirectoryPagination result={invitesResult} directory={invitesDirectory} />
        </TabsContent>
        <TabsContent value="wallet" className="space-y-4 pt-4">
          <div className="master-wallet-band flex flex-col justify-between gap-5 border-b pb-6 sm:flex-row sm:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Coins className="h-5 w-5" />Sua carteira</p>
              <p className="mt-3 text-5xl font-bold tabular-nums">{d.balance.toLocaleString("pt-BR")}</p>
              <p className="mt-1 text-sm text-muted-foreground">créditos disponíveis</p>
            </div>
            <div className="grid grid-cols-3 gap-4 text-center text-sm sm:gap-8">
              {RESELLER_PLANS.map((p) => (
                <div key={p.id}>
                  <p className="font-bold">{p.label}</p>
                  <p className="mt-1 text-muted-foreground">
                    {p.credits} crédito{p.credits > 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">30 dias</p>
                </div>
              ))}
            </div>
          </div>
          {parentQ.data ? (
            <ParentMasterNotice parent={parentQ.data} />
          ) : parentQ.isSuccess ? (
            <>
              <CreditPurchaseOptions
                pix
                unitPriceCents={d.creditUnitPriceCents}
                discountTiers={d.discountTiers}
                priceTiers={d.creditPriceTiers}
                disabled={busy || suspended}
                onSelect={(credits) => setPurchase({ credits, requestId: crypto.randomUUID() })}
              />
              <SubMasterCredits userId={userId} balance={d.balance} disabled={suspended} onDone={() => void cache.invalidateQueries({ queryKey: panelKey })} />
            </>
          ) : null}
          <section>
            <h2 className="mb-3 text-lg font-bold">Meus pedidos</h2>
            <DirectoryToolbar
              directory={ordersDirectory}
              label="pedidos"
              total={ordersResult.total}
              statuses={ORDER_FILTERS}
              period
              numeric
            />
            <p className="my-3 text-xs text-muted-foreground">
              Últimos {d.orders.length} pedidos disponíveis
            </p>
            {ordersResult.total ? (
              <div className="resale-table-wrap">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="p-3">Créditos</th>
                      <th className="p-3">Valor</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Data</th>
                      <th className="p-3">Pagamento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersResult.rows.map((o) => (
                      <tr key={o.id} className="border-b">
                        <td data-label="Créditos" className="p-3">
                          {o.credits_count}
                        </td>
                        <td data-label="Valor" className="p-3">
                          {(o.amount_cents / 100).toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          })}
                        </td>
                        <td data-label="Status" className="p-3">
                          {o.status === "paid"
                            ? "Pago"
                            : o.status === "cancelled"
                              ? "Cancelado"
                              : "Pendente"}
                        </td>
                        <td data-label="Data" className="p-3">
                          {fmtDate(o.created_at)}
                        </td>
                        <td data-label="Pagamento" className="p-3">
                          {o.payment_provider === "mercado_pago" && o.status === "pending" && <Button variant="outline" size="sm" disabled={busy || suspended} onClick={() => run(async () => setPix(await resumePix({ data: { orderId: o.id } })), "Pedido consultado.")}>Abrir Pix</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Nenhum pedido encontrado.</Empty>
            )}
            <DirectoryPagination result={ordersResult} directory={ordersDirectory} />
          </section>
        </TabsContent>
        <TabsContent value="statement" className="space-y-4 pt-4">
          <DirectoryToolbar
            directory={txDirectory}
            label="extrato"
            total={txResult.total}
            statuses={Object.entries(OPERATION_LABEL).map(([value, label]) => ({ value, label }))}
            period
            numeric
          />
          <p className="text-xs text-muted-foreground">
            Últimas {d.transactions.length} movimentações disponíveis
          </p>
          <Statement rows={txResult.rows} />
          <DirectoryPagination result={txResult} directory={txDirectory} />
        </TabsContent>
        <TabsContent value="subs" className="space-y-4 pt-4">
          <p className="text-sm">Seu saldo: <b className="tabular-nums">{d.balance}</b> crédito(s)</p>
          <ResellerRegistrationLinks userId={userId} suspended={suspended} kind="sub_master" />
          <SubMasterCredits userId={userId} balance={d.balance} disabled={suspended} showEmpty onDone={() => void cache.invalidateQueries({ queryKey: panelKey })} />
        </TabsContent>
        <TabsContent value="settings" className="space-y-5 pt-4">
          <header><h2 className="text-lg font-bold">Configurações da revenda</h2></header>
          <MasterWhatsappSettings />
          <WhatsappMessageSettings />
          <MasterPixSettings />
        </TabsContent>
      </Tabs>

      <ResellerPlanSummary />
      {editing && (
        <ResellerContactDialog
          key={editing.id}
          contact={editing}
          title="Editar cliente"
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await editContact({ data });
            await cache.invalidateQueries({ queryKey: panelKey });
          }}
        />
      )}

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && !busy && setRemoving(null)}>
        <AlertDialogContent className="max-h-[90dvh] w-[calc(100%-24px)] overflow-y-auto rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cliente da sua rede?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">{removing?.name || removing?.email || "Este cliente"} sairá da sua lista e terá o acesso comercial suspenso. O cadastro, clientes, aparelhos e listas no UpLIST serão preservados. Não há devolução de créditos nem transferência para a cobrança Forgent.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={busy || suspended} onClick={async () => {
              if (removing && await run(() => removeClient({ data: { accountId: removing.id } }), "Cliente excluído da sua rede.")) setRemoving(null);
            }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Excluir cliente</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={!!purchase} onOpenChange={(o) => !o && !busy && setPurchase(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Comprar créditos via Pix</DialogTitle>
            <DialogDescription>
              Os créditos serão liberados após a confirmação do Mercado Pago.
            </DialogDescription>
          </DialogHeader>
          {purchase && (
            <div className="space-y-2">
              <p>
                {purchase.credits.toLocaleString("pt-BR")} créditos ·{" "}
                {formatCreditPrice(creditOrderCents(purchase.credits, d.creditUnitPriceCents, d.discountTiers, d.creditPriceTiers))}
              </p>
              {!d.creditPriceTiers.length && creditDiscountPercent(purchase.credits, d.discountTiers) > 0 && (
                <p className="text-sm text-primary">
                  Desconto de {creditDiscountPercent(purchase.credits, d.discountTiers)}% aplicado
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setPurchase(null)}>
              Cancelar
            </Button>
            <Button
              disabled={busy || suspended}
              onClick={async () => {
                if (
                  purchase &&
                  (await run(async () => setPix(await request({ data: purchase })), "Pix gerado."))
                )
                  setPurchase(null);
              }}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Gerar Pix
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {pix && <CreditPixDialog key={pix.orderId} initial={pix} onClose={() => setPix(null)} onPaid={() => { void cache.invalidateQueries({ queryKey: panelKey }); }} />}
      <Dialog open={!!confirm} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {preview?.downgrade
                ? "Redução indisponível"
                : preview?.operation === "upgrade"
                  ? "Confirmar upgrade"
                  : confirm?.account.validUntil
                    ? "Confirmar renovação (+30 dias)"
                    : "Confirmar ativação"}
            </DialogTitle>
            <DialogDescription>
              {preview?.downgrade
                ? "O plano atual e o vencimento permanecem inalterados."
                : preview?.operation === "upgrade"
                  ? "Somente a diferença de créditos será descontada. O vencimento será mantido."
                  : "Esta operação adiciona 30 dias e desconta o valor completo do plano."}
            </DialogDescription>
          </DialogHeader>
          {confirm && preview && (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Cliente</dt>
                <dd className="break-words font-medium">{confirm.account.email ?? "—"}</dd>
                <dt className="self-center text-muted-foreground">Plano</dt>
                <dd>
                  <Select
                    disabled={busy}
                    value={confirm.plan}
                    onValueChange={(plan) =>
                      setConfirm({
                        ...confirm,
                        plan: plan as ResellerPlan,
                        requestId: crypto.randomUUID(),
                      })
                    }
                  >
                    <SelectTrigger aria-label="Plano">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RESELLER_PLANS.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.label} · {p.credits} crédito{p.credits > 1 ? "s" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </dd>
                <dt className="text-muted-foreground">Créditos descontados</dt>
                <dd className="font-semibold tabular-nums">{preview.cost}</dd>
                <dt className="text-muted-foreground">Saldo atual</dt>
                <dd className="tabular-nums">{d.balance}</dd>
                <dt className="text-muted-foreground">Saldo após a operação</dt>
                <dd
                  className={`font-semibold tabular-nums ${preview.allowed ? "" : "text-destructive"}`}
                >
                  {preview.remaining}
                </dd>
              </dl>
              <p className="text-sm">
                Vencimento{" "}
                {preview.downgrade || preview.operation === "upgrade"
                  ? "mantido"
                  : "após a operação"}
                :{" "}
                <strong>
                  {fmtDate(preview.downgrade ? confirm.account.validUntil : preview.expires)}
                </strong>
              </p>
              {preview.operation === "upgrade" && (
                <p className="text-sm text-muted-foreground">
                  Diferença: {planCredits(confirm.plan)} − {planCredits(confirm.account.plan)} ={" "}
                  {preview.cost} crédito(s). Limite imediato:{" "}
                  {Number.isFinite(planFor(confirm.plan, false).macs)
                    ? `${planFor(confirm.plan, false).macs} aparelhos`
                    : "aparelhos ilimitados"}
                  .
                </p>
              )}
              {preview.downgrade ? (
                <p role="alert" className="text-sm text-destructive">
                  Não é possível reduzir o plano antes do vencimento. O plano atual permanece ativo,
                  sem devolução de créditos.
                </p>
              ) : (
                !preview.allowed && (
                  <p role="alert" className="text-sm text-destructive">
                    Créditos insuficientes para este plano.
                  </p>
                )
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(null)}>
              Cancelar
            </Button>
            <Button
              disabled={busy || suspended || !renewalsEnabled || !preview?.allowed}
              onClick={async () => {
                if (
                  confirm &&
                  (await run(
                    () =>
                      activate({
                        data: {
                          accountId: confirm.account.id,
                          plan: confirm.plan,
                          requestId: confirm.requestId,
                        },
                      }),
                    preview?.operation === "upgrade"
                      ? "Plano atualizado, mantendo o vencimento."
                      : "Cliente liberado por 30 dias.",
                  ))
                )
                  setConfirm(null);
              }}
            >
              <Check className="mr-2 h-4 w-4" />
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResellerArea({ userId, owner }: { userId: string; owner: boolean }) {
  const readInvites = useServerFn(listResellerInvites);
  const readAccount = useServerFn(getMyResellerAccount);
  const respond = useServerFn(respondResellerInvite);
  const invitesKey = ["reseller-invites", userId];
  const accountKey = ["reseller-account", userId];
  const inv = useQuery({ queryKey: invitesKey, queryFn: () => readInvites() });
  const acc = useQuery({ queryKey: accountKey, queryFn: () => readAccount() });
  const { busy, run } = useRun([
    invitesKey,
    accountKey,
    ["reseller-profile", userId],
    ["license", userId],
  ]);
  if (inv.isPending || acc.isPending)
    return <p className="py-12 text-muted-foreground">Carregando revenda…</p>;
  if (inv.isError || acc.isError)
    return (
      <div className="space-y-4">
        <p role="alert">Não foi possível carregar a revenda.</p>
        <Button
          onClick={() => {
            void inv.refetch();
            void acc.refetch();
          }}
        >
          Tentar novamente
        </Button>
      </div>
    );
  const pending = (inv.data?.received ?? []).filter((i) => i.status === "pending");
  const account = acc.data;
  const status = account ? effectiveStatus(account.status, account.validUntil) : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Handshake className="h-6 w-6 text-primary" />
          Revenda
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {account ? "Seu vínculo comercial" : "Convites de revenda"}
        </p>
      </header>
      {owner && (
        <div className="rounded-lg border bg-card p-4 text-sm">
          Você é o Owner da plataforma.{" "}
          <Link
            to="/owner/revendedores"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Abrir administração de revendedores
          </Link>
        </div>
      )}
      {account && status && (
        <section className="max-w-xl rounded-lg border bg-card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Seu vínculo</h2>
            <StatusBadge status={status} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Master</dt>
            <dd className="break-words">{account.masterEmail ?? "—"}</dd>
            <dt className="text-muted-foreground">Plano</dt>
            <dd>{account.validUntil ? planLabel(account.plan) : "A definir pelo Master"}</dd>
            <dt className="text-muted-foreground">Aparelhos</dt>
            <dd>
              {account.validUntil
                ? Number.isFinite(planFor(account.plan, false).macs)
                  ? planFor(account.plan, false).macs
                  : "Ilimitados"
                : "Aguardando ativação"}
            </dd>
            <dt className="text-muted-foreground">Vencimento</dt>
            <dd>{fmtDate(account.validUntil)}</dd>
            <dt className="text-muted-foreground">Vinculado em</dt>
            <dd>{fmtDate(account.linkedAt)}</dd>
          </dl>
          {status === "pending" && (
            <p className="mt-4 rounded-md bg-muted p-3 text-sm">
              Vínculo aceito. Aguardando a ativação pelo seu Master.
            </p>
          )}
          {status === "expired" && (
            <p className="mt-4 rounded-md bg-muted p-3 text-sm">
              Sua assinatura venceu. Fale com seu Master para renovar.
            </p>
          )}
          {status === "active" && (
            <p className="mt-4 text-sm text-muted-foreground">
              Para renovar, procure seu Master. O pagamento é combinado diretamente com ele.
            </p>
          )}
        </section>
      )}
      {!account && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Convites recebidos</h2>
          {pending.length ? (
            pending.map((i) => (
              <article
                key={i.id}
                className="flex flex-col gap-4 rounded-lg border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold">Convite de revenda</p>
                  <p className="mt-1 break-words text-sm">
                    <Mail className="mr-1 inline h-4 w-4 text-muted-foreground" />
                    Master: {i.master_email ?? "—"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Recebido em {fmtDate(i.created_at)} · expira em {fmtDate(i.expires_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => respond({ data: { inviteId: i.id, accept: false } }),
                        "Convite recusado.",
                      )
                    }
                  >
                    <X className="mr-1 h-4 w-4" />
                    Recusar
                  </Button>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => respond({ data: { inviteId: i.id, accept: true } }),
                        "Convite aceito.",
                      )
                    }
                  >
                    <Check className="mr-1 h-4 w-4" />
                    Aceitar
                  </Button>
                </div>
              </article>
            ))
          ) : (
            <Empty>Você não tem convites pendentes.</Empty>
          )}
        </section>
      )}
    </div>
  );
}

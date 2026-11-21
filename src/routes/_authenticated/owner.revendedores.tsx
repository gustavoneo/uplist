import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Coins,
  Handshake,
  History,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  RefreshCw,
  LayoutDashboard,
  ReceiptText,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Empty, fmtDate, fmtDateTime, Stat, Statement, StatusBadge } from "@/components/ResellerUI";
import {
  adjustMasterCredits,
  createResellerMaster,
  deleteResellerMaster,
  getOwnerResellers,
  setResellerMasterStatus,
  confirmMasterCreditOrder,
} from "@/lib/reseller.functions";
import { effectiveStatus, planLabel } from "@/lib/reseller";
import { MasterRegistrationInvites } from "@/components/MasterRegistrationInvites";
import { formatPhone } from "@/lib/iptv";
import { ResellerContactDialog } from "@/components/ResellerContactDialog";
import { editResellerMasterContact, editCreditTransaction } from "@/lib/reseller.functions";
import type { ResellerContact } from "@/lib/reseller-contact";
import { MasterCreditPriceDialog } from "@/components/MasterCreditPriceDialog";
import { setMasterCreditPrice } from "@/lib/reseller.functions";
import { DEFAULT_CREDIT_UNIT_CENTS } from "@/lib/reseller";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";

export const Route = createFileRoute("/_authenticated/owner/revendedores")({
  head: () => ({
    meta: [
      { title: "Rede de revenda · Owner — UpList" },
      {
        name: "description",
        content: "Administração de Masters, créditos e revendedores do UpList.",
      },
      { property: "og:title", content: "Rede de revenda · Owner — UpList" },
      { property: "og:description", content: "Administração da rede de revenda do UpList." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: OwnerResellersPage,
});

import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { MasterOverview } from "@/components/MasterOverview";
import { CreditPerformance } from "@/components/CreditPerformance";
import {
  ACCOUNT_FILTERS,
  ORDER_FILTERS,
  DirectoryToolbar,
  DirectoryPagination,
  useDashboardDirectory,
} from "@/components/DashboardDirectory";
import { expiresSoon } from "@/lib/dashboard-directory";
import { OPERATION_LABEL, RESELLER_PLANS } from "@/lib/reseller";

type Master = { id: string; email: string | null; status: string; balance: number };

function OwnerResellersPage() {
  const { user } = Route.useRouteContext();
  const read = useServerFn(getOwnerResellers);
  const create = useServerFn(createResellerMaster);
  const remove = useServerFn(deleteResellerMaster);
  const setStatus = useServerFn(setResellerMasterStatus);
  const adjust = useServerFn(adjustMasterCredits);
  const confirmOrder = useServerFn(confirmMasterCreditOrder);
  const editContact = useServerFn(editResellerMasterContact);
  const editTx = useServerFn(editCreditTransaction);
  const saveCreditPrice = useServerFn(setMasterCreditPrice);
  const [priceMaster, setPriceMaster] = useState<{ id: string; email: string | null; customCreditUnitPriceCents: number | null } | null>(null);
  const [txEdit, setTxEdit] = useState<{ id: string; description: string } | null>(null);
  const [editing, setEditing] = useState<ResellerContact | null>(null);
  const cache = useQueryClient();
  const key = ["owner-resellers", user.id];
  const q = useQuery({ queryKey: key, queryFn: () => read() });
  const [tab, setTab] = useState("overview");
  const mastersDirectory = useDashboardDirectory();
  const accountsDirectory = useDashboardDirectory();
  const txDirectory = useDashboardDirectory();
  const ordersDirectory = useDashboardDirectory();
  const invitesDirectory = useDashboardDirectory();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState<{
    id: string;
    credits_count: number;
    amount_cents: number;
    masterEmail: string | null;
  } | null>(null);
  const [toggle, setToggle] = useState<Master | null>(null);
  const [deleting, setDeleting] = useState<Master | null>(null);
  const [credit, setCredit] = useState<{
    master: Master;
    amount: string;
    description: string;
    requestId: string;
  } | null>(null);
  const run = async (op: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await op();
      await cache.invalidateQueries({ queryKey: key });
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
      return false;
    } finally {
      setBusy(false);
    }
  };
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
  const masterOptions = d.masters
    .filter((m) => m.email)
    .map((m) => ({ value: m.email ?? "", label: m.name || m.email || "Master" }));
  const directMasters = d.masters.filter((m) => !m.parentMasterId);
  const subMasters = d.masters.filter((m) => m.parentMasterId);
  const mastersResult = mastersDirectory.apply(directMasters, (m) => ({
    text: `${m.name ?? ""} ${m.email ?? ""} ${m.phone ?? ""}`,
    status: m.status,
    date: m.createdAt,
    value: m.balance,
  }));
  const accountsResult = accountsDirectory.apply(d.accounts, (a) => ({
    text: `${a.email ?? ""} ${a.masterEmail ?? ""}`,
    status: effectiveStatus(a.status, a.validUntil),
    plan: a.validUntil ? a.plan : "unassigned",
    master: a.masterEmail ?? "",
    date: a.validUntil,
    due: expiresSoon(a.status, a.validUntil),
  }));
  const txResult = txDirectory.apply(d.transactions, (t) => ({
    text: `${t.masterEmail ?? ""} ${t.description ?? ""} ${OPERATION_LABEL[t.operation] ?? t.operation}`,
    status: t.operation,
    master: t.masterEmail ?? "",
    date: t.created_at,
    value: Math.abs(t.amount),
  }));
  const ordersResult = ordersDirectory.apply(d.orders, (o) => ({
    text: `${o.masterEmail ?? ""} ${o.credits_count}`,
    status: o.status,
    master: o.masterEmail ?? "",
    date: o.created_at,
    value: o.credits_count,
  }));
  const invitesResult = invitesDirectory.apply(d.invites, (i) => ({
    text: `${i.master_email ?? ""} ${i.invitee_email ?? ""}`,
    status: i.status,
    master: i.master_email ?? "",
    date: i.created_at,
  }));
  const active = directMasters.filter((m) => m.status === "active").length;
  const circulating = d.masters.reduce((s, m) => s + m.balance, 0);
  const amount = Number(credit?.amount);
  const validAmount =
    Number.isInteger(amount) &&
    amount !== 0 &&
    (credit ? credit.master.balance + amount >= 0 : false);

  return (
    <div className="dashboard-workspace resale-workspace master-refresh min-w-0 space-y-7">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
        <div className="dashboard-brand min-w-0">
          <img src={iconAsset.url} alt="UpLIST" />
          <div className="min-w-0">
            <p className="dashboard-kicker">Owner · Gestão comercial</p>
            <h1 className="flex min-w-0 items-center gap-2 text-xl font-bold sm:text-2xl">
              <Handshake className="h-6 w-6 shrink-0 text-primary" />
              <span className="truncate">Rede de revenda</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Masters, clientes e créditos</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Atualizar revendedores"
            title="Atualizar dados"
            disabled={q.isFetching}
            onClick={() => q.refetch()}
          >
            <RefreshCw
              className={`h-4 w-4 ${q.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
            />
          </Button>
          <Button variant="outline" asChild className="shrink-0">
            <Link to="/master" aria-label="Painel Owner">
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Painel Owner</span>
            </Link>
          </Button>
        </div>
      </header>
      <div className="dashboard-metrics grid grid-cols-2 lg:grid-cols-5">
        <Stat label="Masters ativos" value={active} icon={ShieldCheck} />
        <Stat label="Masters suspensos" value={directMasters.length - active} icon={UserX} />
        <Stat label="Sub-revendas" value={subMasters.length} icon={Handshake} />
        <Stat label="Clientes dos Masters" value={d.accounts.length} icon={Users} />
        <Stat label="Créditos em circulação" value={circulating} icon={Coins} />
      </div>
      <Tabs value={tab} onValueChange={setTab} className="dashboard-tabs min-w-0">
        <TabsList className="master-tabs grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4 xl:grid-cols-7 [&>button]:min-w-0 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:text-sm">
          <TabsTrigger value="overview">
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            Visão geral
          </TabsTrigger>
          <TabsTrigger value="masters">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Masters
          </TabsTrigger>
          <TabsTrigger value="subs">
            <Handshake className="h-4 w-4 shrink-0" />
            Sub-revendas
          </TabsTrigger>
          <TabsTrigger value="accounts">
            <Users className="h-4 w-4 shrink-0" />
            Clientes
          </TabsTrigger>
          <TabsTrigger value="tx">
            <ReceiptText className="h-4 w-4 shrink-0" />
            Movimentações
          </TabsTrigger>
          <TabsTrigger value="orders">
            <Coins className="h-4 w-4 shrink-0" />
            Compras
          </TabsTrigger>
          <TabsTrigger value="invites">
            <Link2 className="h-4 w-4 shrink-0" />
            Convites
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-6 pt-4">
          <section className="master-welcome flex flex-wrap items-center justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-primary">Gestão comercial</p><h2>Sua rede de Masters</h2><p className="mt-2 text-sm text-muted-foreground">Masters, clientes, créditos e compras em um só lugar.</p></div><div className="flex flex-wrap gap-2"><Button onClick={() => setTab("masters")}><ShieldCheck className="h-4 w-4" />Gerenciar Masters</Button><Button variant="outline" onClick={() => setTab("orders")}><Coins className="h-4 w-4" />Ver compras</Button></div></section>
          <MasterOverview
            accounts={d.accounts}
            orders={d.orders}
            onAccounts={(status) => {
              accountsDirectory.reset();
              accountsDirectory.change("status", status);
              setTab("accounts");
            }}
            onOrders={() => {
              ordersDirectory.reset();
              ordersDirectory.change("status", "pending");
              setTab("orders");
            }}
          />
          <CreditPerformance rows={d.transactions} />
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <History className="h-5 w-5 text-primary" />
            Movimentações recentes
          </h2>
          <Statement
            rows={d.transactions.slice(0, 10)}
            showMaster
            onEdit={(t) => setTxEdit({ id: t.id, description: t.description ?? "" })}
          />
        </TabsContent>
        <TabsContent value="masters" className="space-y-4 pt-4">
          <MasterRegistrationInvites userId={user.id} />
          <form
            className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => create({ data: { email } }), "Master cadastrado.")) setEmail("");
            }}
          >
            <div className="min-w-0 flex-1">
              <label htmlFor="new-master" className="mb-2 block text-sm font-medium">
                E-mail de uma conta existente
              </label>
              <Input
                id="new-master"
                type="email"
                required
                disabled={busy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="revendedor@exemplo.com"
              />
            </div>
            <Button type="submit" disabled={busy}>
              <Plus className="mr-2 h-4 w-4" />
              Cadastrar Master
            </Button>
          </form>
          <DirectoryToolbar
            directory={mastersDirectory}
            label="Masters"
            total={mastersResult.total}
            statuses={[
              { value: "active", label: "Ativos" },
              { value: "suspended", label: "Suspensos" },
            ]}
            numeric
            period
          />
          {mastersResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">E-mail</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4 text-right">Saldo</th>
                    <th className="py-3 pr-4 text-right">Clientes</th>
                    <th className="py-3 pr-4 text-right">Sub-revendas</th>
                    <th className="py-3 pr-4">Desde</th>
                    <th className="py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {mastersResult.rows.map((m) => (
                    <tr key={m.id} className="border-b">
                      <td data-label="Master" className="max-w-64 break-words py-3 pr-4">
                        <div className="space-y-1">
                          {m.name && <p className="font-semibold">{m.name}</p>}
                          <p>{m.email ?? "—"}</p>
                          {m.phone && (
                            <p className="text-xs text-muted-foreground">{formatPhone(m.phone)}</p>
                          )}
                          <p className="text-xs text-primary">{formatCreditPrice(m.customCreditUnitPriceCents ?? q.data?.creditPricing.unitPriceCents ?? DEFAULT_CREDIT_UNIT_CENTS)} / crédito{m.customCreditUnitPriceCents === null ? " · Padrão" : " · Personalizado"}</p>
                        </div>
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        <StatusBadge status={m.status} />
                      </td>
                      <td
                        data-label="Saldo"
                        className="py-3 pr-4 text-right font-semibold tabular-nums"
                      >
                        {m.balance}
                      </td>
                      <td
                        data-label="Clientes dos Masters"
                        className="py-3 pr-4 text-right tabular-nums"
                      >
                        {m.resellers}
                      </td>
                      <td data-label="Sub-revendas" className="py-3 pr-4 text-right tabular-nums">
                        {m.subCount ? (
                          <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setTab("subs")}>
                            {m.subCount}
                          </button>
                        ) : (
                          0
                        )}
                      </td>
                      <td data-label="Desde" className="py-3 pr-4">
                        {fmtDate(m.createdAt)}
                      </td>
                      <td data-label="Ações" className="py-3">
                        <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                          <Button
                            size="icon"
                            variant="outline"
                            disabled={busy}
                            title="Editar Master"
                            aria-label={`Editar Master ${m.email ?? m.id}`}
                            onClick={() => setEditing(m)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="outline" disabled={busy} title="Preço do crédito" aria-label={`Preço do crédito de ${m.email ?? m.id}`} onClick={() => setPriceMaster(m)}><Coins className="h-4 w-4" /></Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              setCredit({
                                master: m,
                                amount: "",
                                description: "",
                                requestId: crypto.randomUUID(),
                              })
                            }
                          >
                            <Coins className="mr-1 h-4 w-4" />
                            Créditos
                          </Button>
                          <Button
                            size="sm"
                            variant={m.status === "active" ? "destructive" : "default"}
                            disabled={busy}
                            onClick={() => setToggle(m)}
                          >
                            {m.status === "active" ? (
                              <>
                                <UserX className="mr-1 h-4 w-4" />
                                Suspender
                              </>
                            ) : (
                              <>
                                <UserCheck className="mr-1 h-4 w-4" />
                                Reativar
                              </>
                            )}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            disabled={busy}
                            title="Excluir Master"
                            aria-label={`Excluir Master ${m.email ?? m.id}`}
                            onClick={() => setDeleting(m)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nenhum Master encontrado.</Empty>
          )}
          <DirectoryPagination result={mastersResult} directory={mastersDirectory} />
        </TabsContent>
        <TabsContent value="subs" className="space-y-4 pt-4">
          <p className="text-sm text-muted-foreground">Sub-revendas compram créditos do Master vinculado, não de você.</p>
          {subMasters.length ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">Sub-revenda</th>
                    <th className="py-3 pr-4">Master vinculado</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4 text-right">Saldo</th>
                    <th className="py-3 pr-4 text-right">Clientes</th>
                    <th className="py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {subMasters.map((m) => (
                    <tr key={m.id} className="border-b">
                      <td data-label="Sub-revenda" className="max-w-64 break-words py-3 pr-4">
                        <div className="space-y-1">
                          {m.name && <p className="font-semibold">{m.name}</p>}
                          <p>{m.email ?? "—"}</p>
                          {m.phone && <p className="text-xs text-muted-foreground">{formatPhone(m.phone)}</p>}
                        </div>
                      </td>
                      <td data-label="Master vinculado" className="max-w-64 break-words py-3 pr-4">
                        {m.parentName && <p className="font-semibold">{m.parentName}</p>}
                        <p className="text-xs text-muted-foreground">{m.parentEmail ?? "—"}</p>
                      </td>
                      <td data-label="Status" className="py-3 pr-4"><StatusBadge status={m.status} /></td>
                      <td data-label="Saldo" className="py-3 pr-4 text-right font-semibold tabular-nums">{m.balance}</td>
                      <td data-label="Clientes" className="py-3 pr-4 text-right tabular-nums">{m.resellers}</td>
                      <td data-label="Ações" className="py-3">
                        <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                          <Button size="icon" variant="outline" disabled={busy} title="Editar Sub-revenda" aria-label={`Editar Sub-revenda ${m.email ?? m.id}`} onClick={() => setEditing(m)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => setCredit({ master: m, amount: "", description: "", requestId: crypto.randomUUID() })}>
                            <Coins className="mr-1 h-4 w-4" />Créditos
                          </Button>
                          <Button size="sm" variant={m.status === "active" ? "destructive" : "default"} disabled={busy} onClick={() => setToggle(m)}>
                            {m.status === "active" ? (<><UserX className="mr-1 h-4 w-4" />Suspender</>) : (<><UserCheck className="mr-1 h-4 w-4" />Reativar</>)}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nenhuma Sub-revenda cadastrada.</Empty>
          )}
        </TabsContent>
        <TabsContent value="accounts" className="space-y-4 pt-4">
          <DirectoryToolbar
            directory={accountsDirectory}
            label="clientes"
            total={accountsResult.total}
            statuses={ACCOUNT_FILTERS}
            plans={[
              ...RESELLER_PLANS.map((p) => ({ value: p.id, label: p.label })),
              { value: "unassigned", label: "Sem plano ativado" },
            ]}
            masters={masterOptions}
          />
          {accountsResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">Cliente</th>
                    <th className="py-3 pr-4">Master</th>
                    <th className="py-3 pr-4">Plano</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Vencimento</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsResult.rows.map((a) => (
                    <tr key={a.id} className="border-b">
                      <td data-label="Cliente" className="max-w-56 break-words py-3 pr-4">
                        {a.email ?? "—"}
                      </td>
                      <td data-label="Master" className="max-w-56 break-words py-3 pr-4">
                        {a.masterEmail ?? "—"}
                      </td>
                      <td data-label="Plano" className="py-3 pr-4">
                        {a.validUntil ? planLabel(a.plan) : "—"}
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        <StatusBadge status={effectiveStatus(a.status, a.validUntil)} />
                      </td>
                      <td data-label="Vencimento" className="py-3">
                        {fmtDate(a.validUntil)}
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
        <TabsContent value="tx" className="space-y-4 pt-4">
          <DirectoryToolbar
            directory={txDirectory}
            label="movimentações"
            total={txResult.total}
            statuses={Object.entries(OPERATION_LABEL).map(([value, label]) => ({ value, label }))}
            masters={masterOptions}
            period
            numeric
          />
          <p className="text-xs text-muted-foreground">
            Últimas {d.transactions.length} movimentações disponíveis
          </p>
          <Statement
            rows={txResult.rows}
            showMaster
            onEdit={(t) => setTxEdit({ id: t.id, description: t.description ?? "" })}
          />
          <DirectoryPagination result={txResult} directory={txDirectory} />
        </TabsContent>
        <TabsContent value="orders" className="space-y-4 pt-4">
          <DirectoryToolbar
            directory={ordersDirectory}
            label="compras"
            total={ordersResult.total}
            statuses={ORDER_FILTERS}
            masters={masterOptions}
            period
            numeric
          />
          <p className="text-xs text-muted-foreground">
            Últimos {d.orders.length} pedidos disponíveis
          </p>
          {ordersResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">Data</th>
                    <th className="py-3 pr-4">Master</th>
                    <th className="py-3 pr-4 text-right">Créditos</th>
                    <th className="py-3 pr-4 text-right">Valor</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Pago em</th>
                    <th className="py-3">Confirmação</th>
                  </tr>
                </thead>
                <tbody>
                  {ordersResult.rows.map((o) => (
                    <tr key={o.id} className="border-b">
                      <td data-label="Data" className="py-3 pr-4">
                        {fmtDateTime(o.created_at)}
                      </td>
                      <td data-label="Master" className="py-3 pr-4">
                        {o.masterEmail ?? "—"}
                      </td>
                      <td data-label="Créditos" className="py-3 pr-4 text-right tabular-nums">
                        {o.credits_count}
                      </td>
                      <td data-label="Valor" className="py-3 pr-4 text-right tabular-nums">
                        {(o.amount_cents / 100).toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </td>
                      <td data-label="Status" className="py-3 pr-4">
                        {o.status === "paid"
                          ? "Pago"
                          : o.status === "cancelled"
                            ? "Cancelado"
                            : "Pendente"}
                      </td>
                      <td data-label="Pago em" className="py-3">
                        {fmtDateTime(o.paid_at)}
                      </td>
                      <td data-label="Confirmação" className="py-3">
                        {o.status === "pending" && o.payment_provider === "mercado_pago" ? "Automática · Mercado Pago" : o.status === "pending" ? (
                          <Button
                            className="h-auto min-h-9 whitespace-normal text-left"
                            disabled={busy}
                            size="sm"
                            onClick={() => setPayment(o)}
                          >
                            Confirmar recebimento
                          </Button>
                        ) : (
                          "—"
                        )}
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
        </TabsContent>
        <TabsContent value="invites" className="space-y-4 pt-4">
          <DirectoryToolbar
            directory={invitesDirectory}
            label="convites"
            total={invitesResult.total}
            statuses={[
              { value: "pending", label: "Pendentes" },
              { value: "accepted", label: "Aceitos" },
              { value: "cancelled", label: "Cancelados" },
              { value: "expired", label: "Expirados" },
              { value: "rejected", label: "Recusados" },
            ]}
            masters={masterOptions}
            period
          />
          {invitesResult.total ? (
            <div className="resale-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 pr-4">Master</th>
                    <th className="py-3 pr-4">Convidado</th>
                    <th className="py-3 pr-4">Enviado</th>
                    <th className="py-3 pr-4">Expira</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invitesResult.rows.map((i) => (
                    <tr key={i.id} className="border-b">
                      <td data-label="Master" className="py-3 pr-4">
                        {i.master_email ?? "—"}
                      </td>
                      <td data-label="Convidado" className="py-3 pr-4">
                        <Mail className="mr-1 inline h-4 w-4 text-muted-foreground" />
                        {i.invitee_email ?? "—"}
                      </td>
                      <td data-label="Enviado" className="py-3 pr-4">
                        {fmtDate(i.created_at)}
                      </td>
                      <td data-label="Expira" className="py-3 pr-4">
                        {fmtDate(i.expires_at)}
                      </td>
                      <td data-label="Status" className="py-3">
                        <StatusBadge status={i.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Nenhum convite encontrado.</Empty>
          )}
          <DirectoryPagination result={invitesResult} directory={invitesDirectory} />
        </TabsContent>
      </Tabs>

      {priceMaster && <MasterCreditPriceDialog key={priceMaster.id} master={priceMaster} defaultUnitPriceCents={q.data?.creditPricing.unitPriceCents ?? DEFAULT_CREDIT_UNIT_CENTS} onClose={() => setPriceMaster(null)} onSave={(data) => run(() => saveCreditPrice({ data }), "Preço do crédito atualizado.")} />}
      <AlertDialog open={!!payment} onOpenChange={(o) => !o && !busy && setPayment(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar dinheiro recebido?</AlertDialogTitle>
            <AlertDialogDescription>
              {payment?.masterEmail} · {payment?.credits_count} créditos ·{" "}
              {((payment?.amount_cents ?? 0) / 100).toLocaleString("pt-BR", {
                style: "currency",
                currency: "BRL",
              })}
              . Confirme somente após receber o pagamento. A carteira será creditada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <Button
              disabled={busy}
              onClick={async () => {
                if (
                  payment &&
                  (await run(
                    () => confirmOrder({ data: { orderId: payment.id } }),
                    "Pagamento confirmado e créditos liberados.",
                  ))
                )
                  setPayment(null);
              }}
            >
              Recebi, liberar créditos
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!toggle} onOpenChange={(o) => !o && setToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggle?.status === "active" ? "Suspender Master?" : "Reativar Master?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggle?.email}{" "}
              {toggle?.status === "active"
                ? "não poderá enviar convites nem ativar revendedores enquanto estiver suspenso."
                : "voltará a convidar e ativar revendedores."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={async () => {
                if (toggle)
                  await run(
                    () =>
                      setStatus({
                        data: {
                          masterId: toggle.id,
                          status: toggle.status === "active" ? "suspended" : "active",
                        },
                      }),
                    "Status atualizado.",
                  );
                setToggle(null);
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && !busy && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Master e histórico?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.email}. O cadastro Master, a carteira, os convites, as compras e todas as
              movimentações comerciais serão apagados definitivamente. A conta de acesso e os
              clientes pessoais serão mantidos. É necessário saldo zero e nenhum revendedor
              vinculado. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!deleting) return;
                const id = deleting.id;
                if (await run(() => remove({ data: { masterId: id } }), "Master excluído.")) {
                  setDeleting(null);
                  if (credit?.master.id === id) setCredit(null);
                  if (toggle?.id === id) setToggle(null);
                  await cache.invalidateQueries({
                    predicate: (query) =>
                      [
                        "reseller-profile",
                        "master-panel",
                        "reseller-invites",
                        "reseller-account",
                        "license",
                      ].includes(String(query.queryKey[0])),
                  });
                }
              }}
            >
              {busy ? "Excluindo…" : "Excluir Master"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!txEdit} onOpenChange={(o) => !o && setTxEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar movimentação</DialogTitle>
            <DialogDescription>Altere a descrição. Créditos e saldo não mudam.</DialogDescription>
          </DialogHeader>
          {txEdit && (
            <form
              id="tx-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await run(() => editTx({ data: txEdit }), "Movimentação atualizada."))
                  setTxEdit(null);
              }}
            >
              <label htmlFor="tx-desc" className="mb-2 block text-sm font-medium">
                Descrição (opcional)
              </label>
              <Input
                id="tx-desc"
                maxLength={200}
                value={txEdit.description}
                onChange={(e) => setTxEdit({ ...txEdit, description: e.target.value })}
              />
            </form>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTxEdit(null)}>
              Cancelar
            </Button>
            <Button type="submit" form="tx-form" disabled={busy}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {editing && (
        <ResellerContactDialog
          key={editing.id}
          contact={editing}
          title="Editar Master"
          onClose={() => setEditing(null)}
          onSave={async (data) => {
            await editContact({ data });
            await cache.invalidateQueries({ queryKey: key });
          }}
        />
      )}
      <Dialog open={!!credit} onOpenChange={(o) => !o && !busy && setCredit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajuste manual de créditos</DialogTitle>
            <DialogDescription>
              {credit?.master.email} · saldo atual {credit?.master.balance}. Use valores negativos
              para retirar.
            </DialogDescription>
          </DialogHeader>
          {credit && (
            <form
              id="credit-form"
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!validAmount) return;
                if (
                  await run(
                    () =>
                      adjust({
                        data: {
                          masterId: credit.master.id,
                          amount,
                          description: credit.description,
                          requestId: credit.requestId,
                        },
                      }),
                    "Créditos ajustados.",
                  )
                )
                  setCredit(null);
              }}
            >
              <div>
                <label htmlFor="credit-amount" className="mb-2 block text-sm font-medium">
                  Quantidade
                </label>
                <Input
                  id="credit-amount"
                  type="number"
                  step={1}
                  required
                  value={credit.amount}
                  onChange={(e) => setCredit({ ...credit, amount: e.target.value })}
                  placeholder="Ex.: 10 ou -2"
                />
              </div>
              <div>
                <label htmlFor="credit-desc" className="mb-2 block text-sm font-medium">
                  Motivo (opcional)
                </label>
                <Input
                  id="credit-desc"
                  maxLength={200}
                  value={credit.description}
                  onChange={(e) => setCredit({ ...credit, description: e.target.value })}
                  placeholder="Ex.: Bonificação"
                />
              </div>
              {credit.amount !== "" && (
                <p
                  className={`text-sm ${validAmount ? "text-muted-foreground" : "text-destructive"}`}
                >
                  {validAmount
                    ? `Saldo após o ajuste: ${credit.master.balance + amount}`
                    : "Informe um número inteiro diferente de zero que não deixe o saldo negativo."}
                </p>
              )}
            </form>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setCredit(null)}>
              Cancelar
            </Button>
            <Button type="submit" form="credit-form" disabled={busy || !validAmount}>
              Confirmar ajuste
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

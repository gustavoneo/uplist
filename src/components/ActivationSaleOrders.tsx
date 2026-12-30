import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Copy, Link2, Loader2, RefreshCw, UserRound, Building2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { checkActivationSalePix, readActivationSales } from "@/lib/activation-sale.functions";
import { createGerenciaActivation, readGerenciaOrders } from "@/lib/gerencia-clientes.functions";
import { isFastDePixSaleOrder, type ActivationSale } from "@/lib/activation-sale";
import type { SupplierOrder } from "@/lib/gerencia-clientes";
import { ActivationPixCode } from "./ActivationPixCode";
import { SupplierOrderDetails } from "./GerenciaActivationOrders";
import { ActivationOrderIdentity } from "./ActivationOrderIdentity";
import { ActivationOrderRemove } from "./ActivationOrderRemove";

export function ActivationSaleDetails({ sale: original, ownerActions = false, supplierOrder }: { sale: ActivationSale; ownerActions?: boolean; supplierOrder?: SupplierOrder }) {
  const check = useServerFn(checkActivationSalePix);
  const submit = useServerFn(createGerenciaActivation);
  const client = useQueryClient();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<SupplierOrder | null>(null);
  const query = useQuery({ queryKey: ["activation-sale-status", original.id], queryFn: () => check({ data: { id: original.id } }), retry: false, refetchInterval: (q) => q.state.data?.status !== "cancelled" && !q.state.data?.activated ? 15000 : false });
  const sale = query.data ?? original;
  const order = createdOrder ?? supplierOrder;
  const pending = sale.status === "pending" && Date.parse(sale.expires_at) > Date.now();
  async function activate() {
    if (lock.current || submitted || sale.status !== "paid") return;
    lock.current = true; setBusy(true); setSubmitted(true);
    try { const result = await submit({ data: { requestId: crypto.randomUUID(), appSlug: sale.app_slug, fields: { mac: sale.mac, deviceKey: "", name: sale.customer_name, phone: sale.customer_phone } } }); setCreatedOrder(result); toast.success("Pedido enviado; pagamento ao fornecedor disponível abaixo."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Confira os pedidos do fornecedor."); }
    finally { lock.current = false; setBusy(false); await client.invalidateQueries({ queryKey: ["activation-sales"] }); await client.invalidateQueries({ queryKey: ["gerencia-orders"] }); }
  }
  return <div className={ownerActions ? "activation-linked-payments" : "min-w-0 space-y-3"}>
    <div data-party={ownerActions ? "customer" : undefined} className={ownerActions ? "activation-party activation-payment-card min-w-0 space-y-3 rounded-xl border p-5" : "min-w-0 space-y-3"}>
    {ownerActions && <span className="activation-party-label"><UserRound className="h-4 w-4 shrink-0" />Cliente · Recebimento</span>}
    {ownerActions && <header className="flex items-start justify-between gap-2"><h3 className="break-words font-bold">{sale.app_name}</h3><ActivationOrderRemove id={sale.id} kind="sale" /></header>}
    <ActivationOrderIdentity order={sale} />
    <p className={`font-bold ${ownerActions ? "activation-party-value" : ""}`}>{ownerActions ? "Valor da venda ao cliente" : "Valor"}: {(sale.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
    <p className="text-sm text-muted-foreground">{sale.activated ? "Pagamento recebido · app ativado" : sale.status === "paid" ? "Pagamento recebido · aguardando ativação" : sale.status === "cancelled" ? "Pagamento cancelado" : pending ? "Aguardando pagamento" : "Pix expirado"}</p>
    {query.isError && <p className="text-xs text-destructive">Não foi possível consultar o pagamento.</p>}
    {sale.activationCheckFailed && <p className="text-xs text-destructive">Pagamento recebido. Consulta da ativação temporariamente indisponível.</p>}
    {ownerActions && sale.supplierPaymentStatus === "CANCELLED" && <p className="text-sm text-destructive">O pedido no Gerencia Clientes foi cancelado. O pagamento da venda está preservado.</p>}
    {pending && sale.pix_code && <><ActivationPixCode code={sale.pix_code} /><code className="block select-all whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{sale.pix_code}</code><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(sale.pix_code ?? ""); toast.success("Pix copiado"); } catch { toast.error("Selecione e copie o código."); } }}><Copy className="h-4 w-4" />Copiar Pix</Button></>}
    <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="h-4 w-4" />Consultar pagamento</Button>
    {ownerActions && sale.status === "paid" && !sale.supplier_order_id && !order && <Button className="h-auto min-h-10 whitespace-normal" disabled={busy || submitted} onClick={() => void activate()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Gerar pagamento do fornecedor</Button>}
    {ownerActions && sale.status === "paid" && !sale.activated && sale.supplierPaymentStatus === "CANCELLED" && <Button className="h-auto min-h-10 whitespace-normal" disabled={busy || submitted} onClick={() => void activate()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Gerar novo pedido no Gerencia Clientes</Button>}
    </div>
    {ownerActions && <>
      <div className="activation-payment-connector" aria-label="Vínculo entre cliente e fornecedor"><Link2 className="h-4 w-4" /><span>Mesma venda</span><ArrowRight className="activation-payment-arrow h-4 w-4" /></div>
      {order ? <SupplierOrderDetails order={order} /> : <div data-party="supplier" className="activation-party activation-payment-card min-w-0 space-y-3 rounded-xl border border-dashed p-5"><span className="activation-party-label"><Building2 className="h-4 w-4 shrink-0" />Fornecedor · Custo</span><p className="font-bold">Pagamento do fornecedor</p><p className="text-sm text-muted-foreground">{suppliersMissingText(sale)}</p></div>}
    </>}
  </div>;
}
function suppliersMissingText(sale: ActivationSale) {
  return sale.supplier_order_id ? "Os detalhes do pedido vinculado ainda não estão disponíveis. Consulte a aba de pagamentos ao fornecedor." : "Nenhum pedido vinculado disponível. As ações para gerar o pagamento ficam no card do cliente, após o recebimento.";
}
export function ActivationSaleOrders({ userId }: { userId: string }) {
  const read = useServerFn(readActivationSales);
  const readSupplier = useServerFn(readGerenciaOrders);
  const query = useQuery({ queryKey: ["activation-sales", userId], queryFn: () => read(), refetchInterval: 30000 });
  const suppliers = useQuery({ queryKey: ["gerencia-orders", userId], queryFn: () => readSupplier(), refetchInterval: 30000 });
  return <section className="space-y-4 pt-3"><div><h2 className="text-lg font-bold">Vendas e pagamentos vinculados</h2><p className="text-sm text-muted-foreground">Cada linha reúne o recebimento do cliente e o custo do fornecedor da mesma venda.</p></div>{query.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : query.isError ? <Button variant="outline" onClick={() => void query.refetch()}>Recarregar vendas</Button> : !query.data.length ? <p className="text-sm text-muted-foreground">Nenhuma venda.</p> : <div className="space-y-6">{query.data.map((sale) => {
    const order = suppliers.data?.find((row) => row.id === sale.supplier_order_id);
    return <article key={sale.id} className="min-w-0 space-y-2 border-b border-border pb-6 last:border-b-0"><header className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Link2 className="h-3.5 w-3.5" /><span className="font-semibold">Venda #{sale.id.slice(0, 8)}</span>{sale.external_id && <span>· {isFastDePixSaleOrder(sale) ? "FastDePix" : "Mercado Pago"}</span>}<span>· Cliente e fornecedor vinculados</span></header><ActivationSaleDetails sale={sale} ownerActions {...(order ? { supplierOrder: order } : {})} /></article>;
  })}</div>}</section>;
}
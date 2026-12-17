import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, RefreshCw, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { checkActivationSalePix, readActivationSales } from "@/lib/activation-sale.functions";
import { createGerenciaActivation, readGerenciaOrders } from "@/lib/gerencia-clientes.functions";
import type { ActivationSale } from "@/lib/activation-sale";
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
  return <div className="min-w-0 space-y-3">
    {ownerActions && <span className="activation-party-label"><UserRound className="h-4 w-4 shrink-0" />Cliente · Recebimento</span>}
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
    {ownerActions && order && <div className="pt-2"><SupplierOrderDetails order={order} /></div>}
  </div>;
}
export function ActivationSaleOrders({ userId }: { userId: string }) {
  const read = useServerFn(readActivationSales);
  const readSupplier = useServerFn(readGerenciaOrders);
  const query = useQuery({ queryKey: ["activation-sales", userId], queryFn: () => read(), refetchInterval: 30000 });
  const suppliers = useQuery({ queryKey: ["gerencia-orders", userId], queryFn: () => readSupplier(), refetchInterval: 30000 });
  return <section className="space-y-3 border-t border-border pt-5"><h2 className="text-lg font-bold">Vendas · recebimentos no seu Pix</h2>{query.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : query.isError ? <Button variant="outline" onClick={() => void query.refetch()}>Recarregar vendas</Button> : !query.data.length ? <p className="text-sm text-muted-foreground">Nenhuma venda.</p> : <div className="grid items-start gap-3 md:grid-cols-2">{query.data.map((sale) => {
    const order = suppliers.data?.find((row) => row.id === sale.supplier_order_id);
    return <article key={sale.id} data-party="customer" className="activation-party activation-payment-card min-w-0 space-y-3 rounded-lg border p-4"><header className="flex items-start justify-between gap-2"><h3 className="break-words font-bold">{sale.app_name}</h3><ActivationOrderRemove id={sale.id} kind="sale" /></header><ActivationSaleDetails sale={sale} ownerActions {...(order ? { supplierOrder: order } : {})} /></article>;
  })}</div>}</section>;
}
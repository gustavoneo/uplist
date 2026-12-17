import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2, RefreshCw, Building2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { readGerenciaOrders, refreshGerenciaActivation } from "@/lib/gerencia-clientes.functions";
import { safeSupplierPaymentUrl, type SupplierOrder } from "@/lib/gerencia-clientes";
import { ActivationPixCode } from "./ActivationPixCode";
import { ActivationOrderIdentity } from "./ActivationOrderIdentity";
import { ActivationOrderRemove } from "./ActivationOrderRemove";

export function SupplierOrderDetails({ order: original }: { order: SupplierOrder }) {
  const refresh = useServerFn(refreshGerenciaActivation);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const live = useQuery({ queryKey: ["gerencia-status", original.id], queryFn: () => refresh({ data: { id: original.id } }), enabled: !!original.supplier_id, retry: false, staleTime: 15000, refetchInterval: (q) => { const row = q.state.data; return row && (row.activation_status === "ACTIVATED" || row.activation_status === "FAILED" || row.payment_status === "CANCELLED") ? false : 15000; } });
  const order = live.data ?? original;
  useEffect(() => {
    if (live.data?.payment_status === "PAID" && live.data.activation_status === "ACTIVATED") {
      void client.invalidateQueries({ queryKey: ["activation-history"] });
      void client.invalidateQueries({ queryKey: ["gerencia-orders"] });
      void client.invalidateQueries({ queryKey: ["client-directory"] });
    }
  }, [live.data?.payment_status, live.data?.activation_status, client]);
  async function check() {
    if (busy) return;
    setBusy(true);
    try { const result = await refresh({ data: { id: order.id } }); client.setQueryData(["gerencia-status", order.id], result); await client.invalidateQueries({ queryKey: ["gerencia-orders"] }); await client.invalidateQueries({ queryKey: ["activation-history"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível consultar."); }
    finally { setBusy(false); }
  }
  const activated = order.payment_status === "PAID" && order.activation_status === "ACTIVATED";
  const awaitingPayment = !activated && order.payment_status !== "PAID" && order.payment_status !== "CANCELLED";
  const paymentUrl = safeSupplierPaymentUrl(order.payment_url);
  const labels: Record<string, string> = { UNKNOWN: "A confirmar", PENDING: "Pendente", PAID: "Pago", CANCELLED: "Cancelado", SUBMITTING: "Envio iniciado", UNCERTAIN: "Resposta incerta — confira no fornecedor", PAID_WAITING: "Pago, aguardando ativação", ACTIVATED: "Ativado", FAILED: "Falhou", PROCESSING: "Processando" };
  return <div data-party="supplier" className="activation-party activation-payment-card min-w-0 space-y-3 rounded-lg border p-3">
    <span className="activation-party-label"><Building2 className="h-4 w-4 shrink-0" />Fornecedor · Custo</span>
    <p className="activation-party-value text-sm font-bold">Pagamento ao Gerencia Clientes</p>
    <ActivationOrderIdentity order={order} />
    {live.isError && <p className="text-xs text-destructive">Consulta indisponível. O pedido não foi reenviado.</p>}
    <p className="break-words text-sm">Pagamento: {labels[order.payment_status] ?? "Em análise"} · Ativação: {labels[order.activation_status] ?? "Em análise"}</p>
    {order.amount !== null && <p className="activation-party-value font-bold">Custo do fornecedor: {Number(order.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>}
    {order.payment_expires_at && <p className="text-xs text-muted-foreground">Vencimento do pagamento: {new Date(order.payment_expires_at).toLocaleString("pt-BR")}</p>}
    {awaitingPayment && order.pix_code && <>
      <ActivationPixCode code={order.pix_code} title="QR Code Pix do fornecedor" />
      <code className="block max-h-32 overflow-y-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs select-all">{order.pix_code}</code>
      <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(order.pix_code ?? ""); toast.success("Pix copiado"); } catch { toast.error("Selecione e copie o código Pix."); } }}><Copy className="h-4 w-4" />Copiar Pix</Button>
    </>}
    {awaitingPayment && !order.pix_code && paymentUrl && <>
      <p className="text-sm text-muted-foreground">O fornecedor cobra pela InfinitePay. Abra o link, pague por Pix ou cartão e a ativação é confirmada aqui.</p>
      <Button asChild className="h-auto min-h-10 whitespace-normal"><a href={paymentUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" />Pagar fornecedor na InfinitePay</a></Button>
      <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(paymentUrl); toast.success("Link copiado"); } catch { toast.error("Não foi possível copiar o link."); } }}><Copy className="h-4 w-4" />Copiar link de pagamento</Button>
    </>}
    {awaitingPayment && order.supplier_id && !order.pix_code && !paymentUrl && <>
      <p className="text-sm text-destructive">O fornecedor não enviou o Pix nem o link deste pedido. Pague direto no painel do Gerencia Clientes; não gere outro pedido.</p>
      <Button asChild variant="outline" className="h-auto min-h-10 whitespace-normal"><a href="https://painel.gerenciaclientes.com.br" target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" />Abrir Gerencia Clientes</a></Button>
    </>}
    {order.supplier_id && <Button variant="outline" disabled={busy} onClick={() => void check()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Consultar pagamento e ativação</Button>}
  </div>;
}
export function GerenciaActivationOrders({ userId }: { userId: string }) {
  const read = useServerFn(readGerenciaOrders);
  const query = useQuery({ queryKey: ["gerencia-orders", userId], queryFn: () => read(), refetchInterval: 30000 });
  return <section className="space-y-3 border-t border-border pt-5"><h2 className="text-lg font-bold">Fornecedor · pagamentos feitos pelo Owner</h2>
    {query.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : query.isError ? <div><p className="text-sm text-destructive">Não foi possível carregar os pedidos.</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div> : !query.data.length ? <p className="text-sm text-muted-foreground">Nenhum pedido de ativação.</p> : <div className="grid items-start gap-3 md:grid-cols-2">{query.data.map((order) => <article key={order.id} data-party="supplier" className="activation-party activation-payment-card min-w-0 space-y-3 rounded-lg border p-4"><header className="flex items-start justify-between gap-2"><h3 className="break-words font-bold">{order.app_name}</h3><ActivationOrderRemove id={order.id} kind="supplier" /></header><SupplierOrderDetails order={order} /></article>)}</div>}
  </section>;
}
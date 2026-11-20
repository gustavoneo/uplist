import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { checkActivationSalePix, readActivationSales } from "@/lib/activation-sale.functions";
import { createGerenciaActivation } from "@/lib/gerencia-clientes.functions";
import type { ActivationSale } from "@/lib/activation-sale";

export function ActivationSaleDetails({ sale: original, ownerActions = false }: { sale: ActivationSale; ownerActions?: boolean }) {
  const check = useServerFn(checkActivationSalePix);
  const submit = useServerFn(createGerenciaActivation);
  const client = useQueryClient();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const query = useQuery({ queryKey: ["activation-sale-status", original.id], queryFn: () => check({ data: { id: original.id } }), retry: false, refetchInterval: (q) => q.state.data?.status === "pending" ? 15000 : false });
  const sale = query.data ?? original;
  const pending = sale.status === "pending" && Date.parse(sale.expires_at) > Date.now();
  async function activate() {
    if (lock.current || submitted || sale.status !== "paid") return;
    lock.current = true; setBusy(true); setSubmitted(true);
    try { await submit({ data: { requestId: crypto.randomUUID(), appSlug: sale.app_slug, fields: { mac: sale.mac, deviceKey: "", name: sale.customer_name, phone: sale.customer_phone } } }); toast.success("Pedido enviado; pagamento ao fornecedor disponível abaixo."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Confira os pedidos do fornecedor."); }
    finally { lock.current = false; setBusy(false); await client.invalidateQueries({ queryKey: ["activation-sales"] }); await client.invalidateQueries({ queryKey: ["gerencia-orders"] }); }
  }
  return <div className="min-w-0 space-y-3">
    <p className="font-bold">Pix da venda: {(sale.amount_cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
    <p className="text-sm text-muted-foreground">{sale.status === "paid" ? "Pagamento recebido · aguardando ativação" : sale.status === "cancelled" ? "Pagamento cancelado" : pending ? "Aguardando pagamento" : "Pix expirado"}</p>
    {query.isError && <p className="text-xs text-destructive">Não foi possível consultar o pagamento.</p>}
    {pending && sale.pix_code && <><code className="block select-all whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{sale.pix_code}</code><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(sale.pix_code ?? ""); toast.success("Pix da venda copiado"); } catch { toast.error("Selecione e copie o código."); } }}><Copy className="h-4 w-4" />Copiar Pix da venda</Button></>}
    <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="h-4 w-4" />Consultar recebimento</Button>
    {ownerActions && sale.status === "paid" && !sale.supplier_order_id && <Button className="h-auto min-h-10 whitespace-normal" disabled={busy || submitted} onClick={() => void activate()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Solicitar ativação ao fornecedor</Button>}
  </div>;
}
export function ActivationSaleOrders({ userId }: { userId: string }) {
  const read = useServerFn(readActivationSales);
  const query = useQuery({ queryKey: ["activation-sales", userId], queryFn: () => read(), refetchInterval: 30000 });
  return <section className="space-y-3 border-t border-border pt-5"><h2 className="text-lg font-bold">Vendas · recebimentos no seu Pix</h2>{query.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : query.isError ? <Button variant="outline" onClick={() => void query.refetch()}>Recarregar vendas</Button> : !query.data.length ? <p className="text-sm text-muted-foreground">Nenhuma venda.</p> : <div className="grid gap-3 md:grid-cols-2">{query.data.map((sale) => <article key={sale.id} className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4"><h3 className="font-bold">{sale.app_name}</h3><p className="break-all text-sm text-muted-foreground">{sale.customer_name} · {sale.mac}</p><ActivationSaleDetails sale={sale} ownerActions /></article>)}</div>}</section>;
}
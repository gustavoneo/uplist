import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CreditPixDialog } from "@/components/CreditPixDialog";
import { ClientPlanCards } from "@/components/ClientPlanCards";
import { checkClientPix, createClientPix, getClientPixOptions } from "@/lib/master-pix.functions";
import { whatsappLink } from "@/lib/master-pix";
import { planLabel } from "@/lib/reseller";
import type { PixCheckout } from "@/lib/mercado-pago";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { formatPhone } from "@/lib/iptv";
import { RenewalsNotice, useRenewalsEnabled } from "./RenewalsAvailability";

export function ClientPixRenewal() {
  const enabled = useRenewalsEnabled();
  const read = useServerFn(getClientPixOptions), create = useServerFn(createClientPix), check = useServerFn(checkClientPix);
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["client-pix-options"], queryFn: () => read() });
  const [busy, setBusy] = useState<string | null>(null);
  const [pix, setPix] = useState<{ checkout: PixCheckout; plan: string } | null>(null);
  const o = q.data;
  if (q.isPending) return <p className="text-sm text-muted-foreground"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando opções de renovação…</p>;
  if (q.isError) return <div className="space-y-2 border-t pt-4"><p role="alert" className="text-sm text-destructive">Não foi possível carregar os planos e benefícios.</p><Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div>;
  if (!o) return null;
  if (!enabled || o.renewals_enabled === false) return <div className="space-y-3 border-t pt-4"><RenewalsNotice enabled={false} />{o.pending && <Button variant="outline" disabled={!!busy} onClick={async () => {
    setBusy("check");
    try { const payment = await check({ data: { orderId: o.pending!.id } }); toast.info(payment.status === "paid" ? "Pagamento registrado. Confira a liberação com seu Master." : "Pagamento ainda não confirmado."); }
    catch { toast.error("Não foi possível consultar o pagamento."); } finally { setBusy(null); }
  }}>Consultar pagamento anterior</Button>}</div>;
  const offered = o.plans.filter((p) => p.price_cents);
  const anyPix = offered.some((p) => p.available);
  const wa = whatsappLink(o.master_phone, "Olá! Quero renovar meu plano UpLIST.");
  const pay = async (plan: string) => {
    setBusy(plan);
    try { setPix({ checkout: await create({ data: { plan: plan as "start", requestId: crypto.randomUUID() } }), plan }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível gerar o Pix."); }
    finally { setBusy(null); }
  };
  const resume = async () => {
    if (!o.pending) return;
    setBusy("resume");
    try { setPix({ checkout: await check({ data: { orderId: o.pending.id } }), plan: o.pending.plan }); }
    catch { toast.error("Não foi possível abrir o Pix pendente."); }
    finally { setBusy(null); }
  };
  return <div className="space-y-3 border-t pt-4">
    <p className="text-sm font-bold">Renovar ou trocar de plano</p>
    {offered.length > 0 && <ClientPlanCards plans={offered} benefits={o.benefits} busy={busy} onPay={pay} />}
    {anyPix ? <div className="grid gap-2">
      <p className="text-xs text-muted-foreground">Pagamento direto ao seu Master. O plano é liberado automaticamente após a confirmação do Pix.</p>
    </div> : <p role="status" className="text-sm text-muted-foreground">Renovação via Pix indisponível no momento. Fale com seu Master para renovar.</p>}
    {o.pending && <Button variant="link" className="h-auto justify-start whitespace-normal p-0" disabled={!!busy} onClick={resume}>Abrir Pix pendente ({planLabel(o.pending.plan)})</Button>}
    {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="group flex w-full items-center gap-3 rounded-2xl border border-whatsapp/40 bg-whatsapp/10 p-3 transition hover:-translate-y-0.5 hover:border-whatsapp hover:bg-whatsapp/15 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-whatsapp">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-whatsapp shadow-md"><WhatsAppIcon className="h-7 w-7 text-background" /></span>
      <span className="min-w-0 flex-1 text-left"><span className="block text-xs font-medium uppercase tracking-wide text-whatsapp">Chamar no WhatsApp</span><span className="block truncate font-semibold text-foreground">{o.master_name || "Meu Master"}</span><span className="block text-sm text-muted-foreground">{formatPhone(o.master_phone ?? "")}</span></span>
      <ArrowRight className="h-5 w-5 shrink-0 text-whatsapp transition group-hover:translate-x-1" aria-hidden />
    </a>
      : <p className="text-xs text-muted-foreground">Seu Master ainda não cadastrou um WhatsApp.</p>}
    {pix && <CreditPixDialog initial={pix.checkout} check={check} description={`Plano ${planLabel(pix.plan)} · pago ao seu Master`}
      summary={<><span className="text-sm text-muted-foreground">Plano</span><strong className="mt-1 block text-2xl">{planLabel(pix.plan)} · 30 dias</strong></>}
      onClose={() => { setPix(null); void cache.invalidateQueries({ queryKey: ["client-pix-options"] }); }}
      onPaid={(payment) => { if (payment.fulfilled === false) toast.warning(payment.fulfillmentMessage); else toast.success("Pagamento confirmado! Seu plano foi liberado."); void cache.invalidateQueries(); }} />}
  </div>;
}

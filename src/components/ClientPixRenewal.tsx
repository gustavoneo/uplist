import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MessageCircle, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CreditPixDialog } from "@/components/CreditPixDialog";
import { formatCreditPrice } from "@/components/CreditPurchaseOptions";
import { checkClientPix, createClientPix, getClientPixOptions } from "@/lib/master-pix.functions";
import { whatsappLink } from "@/lib/master-pix";
import { planLabel } from "@/lib/reseller";
import type { PixCheckout } from "@/lib/mercado-pago";

export function ClientPixRenewal() {
  const read = useServerFn(getClientPixOptions), create = useServerFn(createClientPix), check = useServerFn(checkClientPix);
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["client-pix-options"], queryFn: () => read() });
  const [busy, setBusy] = useState<string | null>(null);
  const [pix, setPix] = useState<{ checkout: PixCheckout; plan: string } | null>(null);
  const o = q.data;
  if (q.isPending) return <p className="text-sm text-muted-foreground"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Carregando opções de renovação…</p>;
  if (!o) return null;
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
    {anyPix ? <div className="grid gap-2">
      {offered.map((p) => <Button key={p.plan} variant="outline" className="h-auto justify-between whitespace-normal py-3" disabled={!p.available || !!busy} onClick={() => pay(p.plan)}>
        <span className="flex items-center gap-2">{busy === p.plan ? <Loader2 className="animate-spin" /> : <QrCode />}Pix · {planLabel(p.plan)} · 30 dias</span>
        <strong>{formatCreditPrice(p.price_cents!)}</strong>
      </Button>)}
      <p className="text-xs text-muted-foreground">Pagamento direto ao seu Master. O plano é liberado automaticamente após a confirmação do Pix.</p>
      {o.pending && <Button variant="link" className="h-auto justify-start p-0" disabled={!!busy} onClick={resume}>Abrir Pix pendente ({planLabel(o.pending.plan)})</Button>}
    </div> : <p role="status" className="text-sm text-muted-foreground">Renovação via Pix indisponível no momento. Fale com seu Master para renovar.</p>}
    {wa ? <Button asChild variant={anyPix ? "secondary" : "default"} className="w-full"><a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle />Falar com {o.master_name || "meu Master"} no WhatsApp</a></Button>
      : <p className="text-xs text-muted-foreground">Seu Master ainda não cadastrou um WhatsApp.</p>}
    {pix && <CreditPixDialog initial={pix.checkout} check={check} description={`Plano ${planLabel(pix.plan)} · pago ao seu Master`}
      summary={<><span className="text-sm text-muted-foreground">Plano</span><strong className="mt-1 block text-2xl">{planLabel(pix.plan)} · 30 dias</strong></>}
      onClose={() => { setPix(null); void cache.invalidateQueries({ queryKey: ["client-pix-options"] }); }}
      onPaid={() => { toast.success("Pagamento confirmado! Seu plano foi liberado."); void cache.invalidateQueries(); }} />}
  </div>;
}

import { useRef, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Info, KeyRound, Loader2, LockKeyhole, Monitor, Phone, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { activationFormSchema } from "@/lib/activation-form";
import { formatMac, formatPhone } from "@/lib/iptv";
import { ActivationCustomerLookup } from "./ActivationCustomerLookup";
import { createActivationSalePix } from "@/lib/activation-sale.functions";
import type { ActivationSale } from "@/lib/activation-sale";
import { ActivationSaleDetails } from "./ActivationSaleOrders";

export type ActivationApp = { slug: string; name: string; salePrice: number };
const logos = import.meta.glob<{ url: string }>("../assets/activation-logos/*.asset.json", { eager: true, import: "default" });

export function ActivationPurchaseDialog({ app, onClose, activationEnabled = false, unavailableReason }: { app: ActivationApp; onClose: () => void; activationEnabled?: boolean; unavailableReason?: string | undefined }) {
  const create = useServerFn(createActivationSalePix);
  const client = useQueryClient();
  const lock = useRef(false);
  const request = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [order, setOrder] = useState<ActivationSale | null>(null);
  const [fields, setFields] = useState({ mac: "", deviceKey: "", name: "", phone: "" });
  const [errors, setErrors] = useState<Partial<Record<"mac" | "deviceKey" | "name" | "phone", string>>>({});
  const [review, setReview] = useState(false);
  const logo = logos[`../assets/activation-logos/${app.slug}.asset.json`];
  const lifetime = app.slug.includes("vitalicio");
  async function activate() {
    if (lock.current || attempted || !activationEnabled || lifetime) return;
    lock.current = true; setBusy(true); setAttempted(true);
    request.current ??= crypto.randomUUID();
    try { setOrder(await create({ data: { requestId: request.current, appSlug: app.slug, fields } })); await client.invalidateQueries({ queryKey: ["activation-sales"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Confira a venda antes de gerar outra cobrança."); await client.invalidateQueries({ queryKey: ["activation-sales"] }); }
    finally { lock.current = false; setBusy(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = { ...fields, mac: formatMac(fields.mac) };
    const result = activationFormSchema.safeParse(normalized);
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    setFields(result.data);
    setReview(true);
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent className="activation-purchase max-w-lg overflow-x-hidden p-5 sm:p-6">
      <DialogHeader className="text-left">
        <div className="flex items-center gap-4 pr-5">{logo && <img src={logo.url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-contain" />}<div className="min-w-0"><DialogTitle className="break-words text-xl font-extrabold">{app.name}</DialogTitle><DialogDescription className="mt-1">{lifetime ? "Licença vitalícia" : "Licença de 1 ano"}</DialogDescription></div></div>
      </DialogHeader>
      <div className="flex flex-wrap items-baseline gap-2 border-b border-border pb-4"><span className="text-3xl font-extrabold text-primary">{app.salePrice.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span><span className="text-sm text-muted-foreground">{lifetime ? "/ vitalício" : "/ ano"}</span></div>
      <form onSubmit={submit} className="space-y-4">
        {review ? <dl className="space-y-3 text-sm">{[["MAC", fields.mac], ["Device Key", fields.deviceKey], ["Cliente", fields.name], ["Telefone", fields.phone]].map(([label, value]) => <div key={label} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="break-all font-semibold">{value || "Não informado"}</dd></div>)}</dl> : <>
          <div><label htmlFor="activation-mac" className="mb-2 flex items-center gap-2 font-bold"><Monitor className="h-5 w-5 text-primary" />Endereço MAC do dispositivo</label><Input id="activation-mac" className="font-mono uppercase tracking-wider" value={fields.mac} maxLength={17} autoComplete="off" spellCheck={false} placeholder="AA:AA:AA:AA:AA:AA" aria-invalid={!!errors.mac} aria-describedby={errors.mac ? "activation-mac-error" : undefined} onChange={(event) => setFields({ ...fields, mac: formatMac(event.target.value) })} />{errors.mac && <p id="activation-mac-error" className="mt-1 text-sm text-destructive">{errors.mac}</p>}</div>
          <p className="flex gap-2 rounded-lg bg-primary/10 p-3 text-xs"><Info className="h-4 w-4 shrink-0 text-primary" /><span>Confira o MAC no aplicativo. O número 0 (zero) é diferente da letra O.</span></p>
          <div><label htmlFor="activation-key" className="mb-2 flex items-center gap-2 text-sm font-bold"><KeyRound className="h-4 w-4 text-primary" />Device Key <span className="ml-auto text-xs font-normal text-muted-foreground">Opcional</span></label><Input id="activation-key" value={fields.deviceKey} maxLength={100} autoComplete="off" placeholder="Chave do dispositivo" aria-invalid={!!errors.deviceKey} onChange={(event) => setFields({ ...fields, deviceKey: event.target.value })} />{errors.deviceKey && <p className="mt-1 text-sm text-destructive">{errors.deviceKey}</p>}</div>
          <div className="border-t border-border pt-4"><p className="mb-3 flex items-center gap-2 text-sm font-bold"><UserRound className="h-5 w-5 text-primary" />Dados do cliente<span className="ml-auto text-xs font-normal text-muted-foreground">Opcionais</span></p><div className="grid gap-3 sm:grid-cols-2"><div><label htmlFor="activation-name" className="mb-1 block text-sm font-semibold">Nome do cliente</label><Input id="activation-name" maxLength={100} placeholder="Ex: João Silva" value={fields.name} onChange={(event) => setFields({ ...fields, name: event.target.value })} /><ActivationCustomerLookup name={fields.name} appSlug={app.slug} onSelect={(name, phone, device) => setFields((current) => ({ ...current, name, phone: formatPhone(phone), ...(device ? { mac: formatMac(device.mac), deviceKey: device.key ?? "" } : {}) }))} />{errors.name && <p className="mt-1 text-sm text-destructive">{errors.name}</p>}</div><div><label htmlFor="activation-phone" className="mb-1 flex items-center gap-1 text-sm font-semibold"><Phone className="h-3.5 w-3.5" />Telefone</label><Input id="activation-phone" type="tel" maxLength={40} placeholder="DDD ou +DDI" value={fields.phone} aria-invalid={!!errors.phone} onChange={(event) => setFields({ ...fields, phone: formatPhone(event.target.value) })} />{errors.phone && <p className="mt-1 text-sm text-destructive">{errors.phone}</p>}</div></div></div>
        </>}
        <p className="flex gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-4 w-4 shrink-0" />{activationEnabled ? "Após a confirmação do pagamento, acompanhe o status da sua ativação." : unavailableReason ?? "Compras indisponíveis. Nenhum cliente ou aparelho será cadastrado nesta prévia."}</p>
        {order ? <ActivationSaleDetails sale={order} /> : review ? <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy || attempted} onClick={() => setReview(false)}>Editar dados</Button><Button type="button" disabled={!activationEnabled || lifetime || busy || attempted} onClick={() => void activate()} className="h-auto min-h-10 flex-1 whitespace-normal">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}{activationEnabled ? attempted ? "Confira o pagamento nos pedidos" : "Confirmar e gerar Pix" : "Compra indisponível"}</Button></div> : <Button type="submit" className="h-11 w-full font-bold">Revisar dados<ArrowRight className="h-4 w-4" /></Button>}
      </form>
    </DialogContent>
  </Dialog>;
}
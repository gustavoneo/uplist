import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Copy, Loader2, RefreshCw, Clock3, ShieldCheck, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { checkCreditPix } from "@/lib/mercado-pago.functions";
import type { PixCheckout } from "@/lib/mercado-pago";
import { formatCreditPrice } from "./CreditPurchaseOptions";
import { RenewalsNotice, useRenewalsEnabled } from "./RenewalsAvailability";

export function CreditPixDialog({ initial, onClose, onPaid, check, description = "Compra de créditos UpLIST", summary }: { initial: PixCheckout; onClose: () => void; onPaid: (payment: PixCheckout) => void; check?: (input: { data: { orderId: string } }) => Promise<PixCheckout>; description?: string; summary?: ReactNode }) {
  const renewalsEnabled = useRenewalsEnabled();
  const renewalBlocked = initial.fulfilled !== undefined && !renewalsEnabled;
  const ownRead = useServerFn(checkCreditPix);
  const read = check ?? ownRead;
  const [payment, setPayment] = useState(initial);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const lock = useRef(false), announced = useRef(false);
  const remaining = Math.max(0, Math.ceil(((payment.expiresAt ? Date.parse(payment.expiresAt) : now) - now) / 1000));
  const refresh = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { setPayment(await read({ data: { orderId: payment.orderId } })); setError(""); }
    catch { setError("Não foi possível consultar agora. Seu pedido permanece salvo."); }
    finally { lock.current = false; setBusy(false); }
  };
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (payment.status !== "pending" || remaining === 0) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 10000);
    return () => window.clearInterval(timer);
  }, [payment.orderId, payment.status, remaining === 0]);
  useEffect(() => {
    if (payment.status === "paid" && !announced.current) { announced.current = true; onPaid(payment); }
  }, [payment.status, onPaid]);
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="pix-checkout sm:max-w-2xl">
    <DialogHeader className="text-left"><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-primary"><ScanLine className="h-4 w-4" />Mercado Pago · Pix</div><DialogTitle className="text-2xl">{payment.status === "paid" ? "Pagamento confirmado" : "Pagamento Pix"}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
    <div className="pix-order-summary"><div>{summary ?? <><span className="text-sm text-muted-foreground">Créditos para sua carteira</span><strong className="mt-1 block text-2xl tabular-nums">{payment.credits.toLocaleString("pt-BR")} <span className="text-sm font-medium">créditos</span></strong></>}</div><div className="sm:text-right"><span className="text-sm text-muted-foreground">Total a pagar</span><strong className="mt-1 block text-2xl text-primary tabular-nums">{formatCreditPrice(payment.amountCents)}</strong></div></div>
    {payment.status === "paid" ? <div className="flex flex-col items-center gap-3 py-6 text-primary"><CheckCircle2 className="h-12 w-12" /><p className="font-semibold">{payment.fulfillmentMessage ?? "Créditos adicionados à sua carteira."}</p></div> : payment.status === "cancelled" ? <p role="status">Pagamento cancelado pelo Mercado Pago.</p> : <div className="min-w-0 space-y-4">
      {renewalBlocked ? <RenewalsNotice enabled={false} /> : remaining > 0 && payment.code ? <div className="pix-payment-grid"><div className="flex flex-col items-center gap-3"><div className="pix-qr"><QRCodeSVG value={payment.code} size={196} bgColor="var(--pix-paper)" fgColor="var(--pix-ink)" marginSize={2} title="QR Code Pix" /></div><span className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock3 className="h-4 w-4" />Válido por <strong className="text-foreground tabular-nums">{Math.floor(remaining / 60).toString().padStart(2, "0")}:{(remaining % 60).toString().padStart(2, "0")}</strong></span></div><div className="min-w-0 space-y-3"><label htmlFor="pix-full-code" className="block text-sm font-bold">Pix Copia e Cola</label><div id="pix-full-code" role="textbox" aria-label="Código Pix completo" aria-readonly="true" tabIndex={0} className="pix-full-code">{payment.code}</div><Button className="w-full" onClick={async () => { try { await navigator.clipboard.writeText(payment.code ?? ""); setCopied(true); toast.success("Código Pix copiado."); } catch { toast.error("Não foi possível copiar."); } }}>{copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Código copiado" : "Copiar código Pix"}</Button></div></div> : <p role="status">{remaining === 0 ? "Pix expirado. Consulte o pagamento antes de criar outro pedido." : "O código Pix ainda não está disponível. Consulte novamente."}</p>}
      <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />Créditos liberados após confirmação do pagamento.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>}
    <DialogFooter className="border-t pt-4"><Button variant="ghost" onClick={onClose}>Fechar</Button>{payment.status !== "paid" && <Button variant="outline" disabled={busy} onClick={() => void refresh()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Consultar pagamento</Button>}</DialogFooter>
  </DialogContent></Dialog>;
}
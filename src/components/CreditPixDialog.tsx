import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Copy, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { checkCreditPix } from "@/lib/mercado-pago.functions";
import type { PixCheckout } from "@/lib/mercado-pago";
import { formatCreditPrice } from "./CreditPurchaseOptions";

export function CreditPixDialog({ initial, onClose, onPaid }: { initial: PixCheckout; onClose: () => void; onPaid: () => void }) {
  const read = useServerFn(checkCreditPix);
  const [payment, setPayment] = useState(initial);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    if (payment.status === "paid" && !announced.current) { announced.current = true; onPaid(); }
  }, [payment.status, onPaid]);
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-w-md">
    <DialogHeader><DialogTitle>{payment.status === "paid" ? "Pagamento confirmado" : "Pagamento Pix"}</DialogTitle><DialogDescription>{payment.credits.toLocaleString("pt-BR")} créditos · {formatCreditPrice(payment.amountCents)}</DialogDescription></DialogHeader>
    {payment.status === "paid" ? <div className="flex flex-col items-center gap-3 py-6 text-primary"><CheckCircle2 className="h-12 w-12" /><p className="font-semibold">Créditos adicionados à sua carteira.</p></div> : payment.status === "cancelled" ? <p role="status">Pagamento cancelado pelo Mercado Pago.</p> : <div className="min-w-0 space-y-4">
      {remaining > 0 && payment.code ? <><div className="mx-auto w-fit rounded-lg bg-foreground p-3"><QRCodeSVG value={payment.code} size={208} bgColor="var(--foreground)" fgColor="var(--background)" title="QR Code Pix" /></div><Button className="w-full" onClick={async () => { try { await navigator.clipboard.writeText(payment.code ?? ""); toast.success("Código Pix copiado."); } catch { toast.error("Não foi possível copiar."); } }}><Copy className="h-4 w-4" />Copiar código Pix</Button></> : <p role="status">{remaining === 0 ? "Pix expirado. Consulte o pagamento antes de criar outro pedido." : "O código Pix ainda não está disponível. Consulte novamente."}</p>}
      <p className="text-center text-sm text-muted-foreground">{remaining > 0 ? `Válido por ${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}` : "Prazo de pagamento encerrado"}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>}
    <DialogFooter><Button variant="outline" onClick={onClose}>Fechar</Button>{payment.status !== "paid" && <Button variant="outline" disabled={busy} onClick={() => void refresh()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Consultar pagamento</Button>}</DialogFooter>
  </DialogContent></Dialog>;
}
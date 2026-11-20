import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { hideActivationOrder } from "@/lib/activation-order.functions";
import { Button } from "./ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "./ui/alert-dialog";

export function ActivationOrderRemove({ id, kind }: { id: string; kind: "sale" | "supplier" }) {
  const remove = useServerFn(hideActivationOrder);
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function confirm() {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      await remove({ data: { id, kind } });
      await client.invalidateQueries({ queryKey: [kind === "sale" ? "activation-sales" : "gerencia-orders"] });
      setOpen(false); toast.success("Pedido removido do histórico.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível remover."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Button variant="ghost" size="icon" title="Apagar do histórico" aria-label="Apagar do histórico" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
    <AlertDialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Apagar pedido do histórico?</AlertDialogTitle><AlertDialogDescription>O pedido sairá desta lista. Isso não cancela o Pix nem a ativação e não apaga os registros de pagamento.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={() => void confirm()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Apagar do histórico</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}
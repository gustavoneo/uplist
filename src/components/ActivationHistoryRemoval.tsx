import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

export function ActivationHistoryRemoval({ ids, all = false, onRemove }: { ids: string[]; all?: boolean; onRemove: (ids: string[]) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    if (busy) return;
    setBusy(true);
    try { await onRemove(ids); setOpen(false); toast.success(all ? "Histórico apagado." : "Ativação removida do histórico."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível apagar o histórico."); }
    finally { setBusy(false); }
  }
  return <>
    <Button variant="outline" size={all ? "default" : "icon"} disabled={!ids.length} aria-label={all ? "Apagar todo o histórico" : "Apagar ativação do histórico"} title={all ? "Apagar todo o histórico" : "Apagar ativação do histórico"} onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" />{all && "Apagar histórico"}</Button>
    <AlertDialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{all ? "Apagar todo o seu histórico?" : "Apagar esta ativação do histórico?"}</AlertDialogTitle><AlertDialogDescription>O item sai apenas do seu histórico. Pagamentos e ativações não são cancelados, e o histórico de outras contas não muda.{all && ` Serão removidos ${ids.length} itens, incluindo os que não aparecem no filtro atual.`}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={() => void confirm()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{busy ? "Apagando…" : "Apagar"}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
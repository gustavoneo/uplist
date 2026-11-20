import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { readOwnActivationHistory } from "@/lib/activation-history.functions";
import { useActivationHistoryRemoval } from "@/lib/use-activation-history-removal";
import { ActivationHistoryRemoval } from "./ActivationHistoryRemoval";

export function ActivationHistoryDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const read = useServerFn(readOwnActivationHistory);
  const remove = useActivationHistoryRemoval(userId);
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["activation-history", userId], queryFn: () => read() });
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader><DialogTitle>Histórico de ativações</DialogTitle><DialogDescription>Ativações da sua conta</DialogDescription></DialogHeader>
      {!!data?.length && <div className="flex justify-end"><ActivationHistoryRemoval all ids={data.map((entry) => entry.id)} onRemove={remove} /></div>}
      {isPending ? <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Carregando histórico…</div>
        : isError ? <div role="alert" className="space-y-3 py-6 text-center"><p>Não foi possível carregar seu histórico.</p><Button variant="outline" onClick={() => void refetch()}>Tentar novamente</Button></div>
        : !data?.length ? <div className="py-10 text-center text-muted-foreground"><History className="mx-auto mb-3 h-8 w-8" /><p>Nenhuma ativação realizada.</p></div>
        : <div className="divide-y divide-border">{[...data].sort((a, b) => b.activatedAt.localeCompare(a.activatedAt)).map((entry) => <article key={entry.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
          <div className="min-w-0"><h3 className="break-words font-bold">{entry.appName}</h3><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{entry.mac}</p>{entry.customerName && <p className="mt-1 break-words text-sm">{entry.customerName}</p>}<p className="mt-1 text-xs text-muted-foreground">{new Date(entry.activatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p></div>
          <div className="space-y-2 text-right"><p className="font-bold">{entry.salePrice.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p><p className={`mt-1 text-xs ${entry.status && entry.status !== "activated" ? "text-warning" : "text-success"}`}>{entry.status === "awaiting_payment" ? "Aguardando pagamento" : entry.status === "awaiting_activation" ? "Aguardando ativação" : "Ativado"}</p><ActivationHistoryRemoval ids={[entry.id]} onRemove={remove} /></div>
        </article>)}</div>}
    </DialogContent>
  </Dialog>;
}
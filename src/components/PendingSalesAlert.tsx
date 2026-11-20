import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { BellRing } from "lucide-react";
import { readPendingSupplierSales } from "@/lib/pending-sales.functions";
import { Button } from "@/components/ui/button";

export function usePendingSupplierSales(enabled: boolean) {
  const read = useServerFn(readPendingSupplierSales);
  const q = useQuery({ queryKey: ["pending-supplier-sales"], queryFn: () => read(), enabled, refetchInterval: 60000, retry: false });
  return enabled ? q.data?.count ?? 0 : 0;
}

export function PendingSalesBadge({ count, mini }: { count: number; mini: boolean }) {
  if (!count) return null;
  return <span aria-label={`${count} ativações pendentes`} className={`grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-black text-destructive-foreground ${mini ? "absolute right-1 top-0" : "ml-auto"}`}>{count > 99 ? "99+" : count}</span>;
}

export function PendingSalesCard() {
  const count = usePendingSupplierSales(true);
  if (!count) return null;
  return <div className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
    <BellRing className="h-5 w-5 shrink-0 text-destructive" />
    <div className="min-w-0 flex-1"><p className="font-bold">{count === 1 ? "1 ativação pendente com fornecedor" : `${count} ativações pendentes com fornecedor`}</p><p className="text-sm text-muted-foreground">Clientes já pagaram. Pague o fornecedor para liberar o app.</p></div>
    <Button asChild size="sm"><Link to="/historico-vendas">Ver vendas</Link></Button>
  </div>;
}

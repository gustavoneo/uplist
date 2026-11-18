import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, fmtDate } from "@/components/ResellerUI";
import { getMasterReferrals } from "@/lib/reseller.functions";
import { referralUrl } from "@/lib/referral";

export function MasterReferralLink({ userId }: { userId: string }) {
  const read = useServerFn(getMasterReferrals);
  const q = useQuery({ queryKey: ["master-referrals", userId], queryFn: () => read() });
  const url = q.data?.code && typeof window !== "undefined" ? referralUrl(window.location.origin, q.data.code) : "";
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast.success("Link copiado."); } catch { toast.error("Não foi possível copiar."); } };
  return (
    <section className="dashboard-referral space-y-3 border-y py-5">
      <div className="flex min-w-0 items-center gap-2"><Share2 className="h-5 w-5 shrink-0 text-primary" /><h2 className="truncate text-lg font-bold">Link de indicação fixo</h2></div>
      <p className="text-sm text-muted-foreground">Envie para seus clientes. Quem se cadastrar por este link ganha os 3 dias de teste e fica vinculado a você.</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input readOnly aria-label="Link de indicação" value={q.isLoading ? "Carregando…" : url} onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" onClick={copy} disabled={!url}><Copy className="h-4 w-4" /><span className="hidden sm:inline">Copiar</span></Button>
      </div>
      <h3 className="pt-2 text-sm font-semibold">Clientes indicados ({q.data?.clients.length ?? 0})</h3>
      {q.data?.clients.length ? <ul className="divide-y rounded-lg border text-sm">{q.data.clients.map((c) => <li key={c.id} className="flex min-w-0 justify-between gap-3 px-3 py-2"><span className="truncate">{c.email ?? "—"}</span><span className="shrink-0 text-muted-foreground">{fmtDate(c.createdAt)}</span></li>)}</ul> : <Empty>{q.isError ? "Não foi possível carregar os indicados." : "Nenhum cliente indicado ainda."}</Empty>}
    </section>
  );
}

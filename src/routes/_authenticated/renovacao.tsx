import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { ArrowRight, RefreshCw, Search, Unplug } from "lucide-react";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { getPanelConnection } from "@/lib/panels.functions";
import { usePanelSessions } from "@/components/PanelSessions";
import { PanelChoices } from "@/components/PanelChoices";
import { RenewClientList } from "@/components/RenewClientList";
import { SigmaRenewDialog } from "@/components/SigmaRenewDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/renovacao")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/renovacao", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Renovação — UpLIST" },
    { name: "description", content: "Renove clientes dos seus painéis Sigma em poucos cliques." },
    { property: "og:title", content: "Renovação — UpLIST" },
    { property: "og:description", content: "Escolha o painel, o cliente e o plano para renovar." },
  ] }),
  component: RenewPage,
});

function RenewPage() {
  const { user } = Route.useRouteContext();
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", user.id], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const sigma = query.data.filter((p) => p.engine === "sigma" && sessions[p.id]);
  const [panelId, setPanelId] = useState("");
  const [picked, setPicked] = useState<{ customerId?: string; search?: boolean; quick?: boolean } | null>(null);
  const target = sigma.find((p) => p.id === panelId) ?? (sigma.length === 1 ? sigma[0] : undefined);
  const session = target ? sessions[target.id] : undefined;

  return <div className="trial-workspace mx-auto w-full space-y-6">
    <header className="border-b pb-5">
      <h1 className="flex items-center gap-3 text-2xl font-bold"><span data-tone="renewal" className="trial-tone trial-icon grid size-10 shrink-0 place-items-center rounded-lg"><RefreshCw className="size-6" /></span>Renovação</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sigma · {sigma.length} painel{sigma.length === 1 ? " conectado" : "s conectados"} · também transforma um teste em plano pago.</p>
    </header>
    {!sigma.length ? <div className="flex min-h-56 flex-col items-center justify-center gap-3 py-8 text-center"><Unplug className="size-8 text-muted-foreground" /><h3 className="font-semibold">Nenhum painel Sigma conectado</h3><Button asChild variant="outline"><Link to="/paineis">Conectar painel<ArrowRight className="size-4" /></Link></Button></div>
      : <div className="space-y-4">
        <div className="min-w-0 space-y-2"><Label>Painel para renovação</Label><PanelChoices label="Painel para renovação" value={target?.id ?? ""} onChange={(id) => { setPanelId(id); setPicked(null); }} panels={sigma.map((p) => ({ id: p.id, name: p.name, type: "Sigma", connected: true }))} /></div>
        <Button variant="outline" disabled={!target} onClick={() => setPicked({ search: true })}><Search className="size-4" />Buscar outro cliente</Button>
        {target && session && <RenewClientList key={target.id} panel={target} token={session.token} onPick={(customerId, quick) => setPicked({ customerId, quick: !!quick })} />}
        {target && session && picked?.customerId && <SigmaRenewDialog key={`inline:${target.id}:${picked.customerId}:${picked.quick}`} inline quick={!!picked.quick} open onOpenChange={(o) => { if (!o) setPicked(null); }} panel={target} token={session.token} customerId={picked.customerId} />}
      </div>}
    {target && session && picked?.search && <SigmaRenewDialog key={`search:${target.id}`} open onOpenChange={(o) => { if (!o) setPicked(null); }} panel={target} token={session.token} />}
  </div>;
}

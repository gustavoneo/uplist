import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getPanelConnection } from "@/lib/panels.functions";
import { panelCanConnect, panelCanTrySigma, PANEL_CATALOG } from "@/lib/panels";
import { usePanelSessions } from "@/components/PanelSessions";
import { SigmaMigration } from "@/components/SigmaMigration";
import { ProgestorMigration } from "@/components/ProgestorMigration";
import { PanelServerChange } from "@/components/PanelServerChange";

export function PanelWorkspace({ userId, mode, initialUrl, onMigrated }: {
  userId: string; mode: "import" | "change"; initialUrl?: string;
  onMigrated?: (url: string, name: string) => void;
}) {
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const [id, setId] = useState("");
  const available = query.data.filter((server) => mode === "change" ? server.engine === "sigma" : true);
  const defaultServer = available.find((server) => sessions[server.id] || (panelCanConnect(server) && server.connected_at)) ?? available[0];
  const selected = available.find((server) => server.id === id) ?? defaultServer;
  const session = selected ? sessions[selected.id] : undefined;
  return <div className="space-y-4">
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">{mode === "change" ? "Painel do cliente" : "Painel que receberá os clientes"}</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Painéis">
        {available.map((server) => <Button key={server.id} variant={selected?.id === server.id ? "default" : "outline"} aria-pressed={selected?.id === server.id} onClick={() => setId(server.id)} className="h-auto min-h-10 max-w-full whitespace-normal text-left">
          <span className="min-w-0 break-words">{server.name}<span className="ml-2 text-xs opacity-70">{PANEL_CATALOG.find((engine) => engine.id === server.engine)?.name}</span></span>
        </Button>)}
      </div>
    </div>
    {!available.length && <p className="text-sm text-muted-foreground">{mode === "change" ? "Nenhum painel Sigma cadastrado para troca." : "Nenhum servidor cadastrado."}</p>}
    {selected && <>
      {panelCanTrySigma(selected) && session ? mode === "change"
        ? <PanelServerChange key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrl } : {})} {...(onMigrated ? { onMigrated } : {})} />
        : <SigmaMigration key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrls: initialUrl } : {})} />
        : panelCanConnect(selected) && selected.connected_at && mode === "import"
          ? <ProgestorMigration key={selected.id} connectionId={selected.id} />
          : <p className="text-sm text-muted-foreground">{mode === "change" && selected.engine !== "sigma" ? "Troca interna indisponível neste painel; destinos e modalidades ainda não foram validados." : panelCanTrySigma(selected) || panelCanConnect(selected) ? "Conecte este servidor em Painéis com usuário e senha." : "As ações deste tipo de painel ainda não foram validadas."}</p>}
    </>}
    <Button variant="outline" asChild><Link to="/paineis">Gerenciar conexões</Link></Button>
  </div>;
}
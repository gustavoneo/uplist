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
import { PanelMigrationSource } from "@/components/PanelMigrationSource";

export function PanelWorkspace({ userId, mode, initialUrl, playlistOnly = false, onMigrated }: {
  userId: string; mode: "import" | "change"; initialUrl?: string;
  playlistOnly?: boolean;
  onMigrated?: (url: string, name: string) => void;
}) {
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const [id, setId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [sourceUrls, setSourceUrls] = useState("");
  const available = query.data.filter((server) => mode === "change" ? server.engine === "sigma" : true);
  const defaultServer = available.find((server) => sessions[server.id] || (panelCanConnect(server) && server.connected_at)) ?? available[0];
  const selected = available.find((server) => server.id === id) ?? defaultServer;
  const session = selected ? sessions[selected.id] : undefined;
  const source = playlistOnly ? undefined : query.data.find((server) => server.id === sourceId);
  const importUrls = playlistOnly ? initialUrl || "" : sourceUrls || initialUrl || "";
  return <div className="space-y-4">
    {mode === "import" && !playlistOnly && <section className="space-y-3">
      <h2 className="text-sm font-semibold">Servidor de origem</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Servidores de origem">
        <Button variant={!sourceId ? "default" : "outline"} onClick={() => { setSourceId(""); setSourceUrls(""); }}>Link M3U</Button>
        {query.data.map((server) => <Button key={server.id} disabled={server.id === selected?.id} variant={sourceId === server.id ? "default" : "outline"} onClick={() => { setSourceId(server.id); setSourceUrls(""); }}>{server.name}</Button>)}
      </div>
      {source && <PanelMigrationSource key={source.id} server={source} {...(sessions[source.id] ? { session: sessions[source.id] } : {})} onSelected={setSourceUrls} />}
    </section>}
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">{mode === "change" ? "Painel do cliente" : "Painel que receberá os clientes"}</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Painéis">
        {available.map((server) => <Button key={server.id} disabled={mode === "import" && server.id === sourceId} variant={selected?.id === server.id ? "default" : "outline"} aria-pressed={selected?.id === server.id} onClick={() => setId(server.id)} className="h-auto min-h-10 max-w-full whitespace-normal text-left">
          <span className="min-w-0 break-words">{server.name}<span className="ml-2 text-xs opacity-70">{PANEL_CATALOG.find((engine) => engine.id === server.engine)?.name}</span></span>
        </Button>)}
      </div>
    </div>
    {!available.length && <p className="text-sm text-muted-foreground">{mode === "change" ? "Nenhum painel Sigma cadastrado para troca." : "Nenhum servidor cadastrado."}</p>}
    {selected && <>
      {panelCanTrySigma(selected) && session ? mode === "change"
        ? <PanelServerChange key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrl } : {})} {...(onMigrated ? { onMigrated } : {})} />
        : sourceId && !sourceUrls ? <p className="text-sm text-muted-foreground">Selecione os clientes de origem e prepare as listas.</p>
          : <SigmaMigration key={`${selected.id}:${importUrls}`} connectionId={selected.id} connectionName={selected.name} session={session} initialUrls={importUrls} playlistOnly={playlistOnly} {...(onMigrated ? { onMigrated } : {})} />
        : panelCanConnect(selected) && selected.connected_at && mode === "import"
          ? sourceId && !sourceUrls ? <p className="text-sm text-muted-foreground">Selecione os clientes de origem e prepare as listas.</p> : <ProgestorMigration key={`${selected.id}:${importUrls}`} connectionId={selected.id} connectionName={selected.name} initialUrls={importUrls} playlistOnly={playlistOnly} {...(onMigrated ? { onMigrated } : {})} />
          : <p className="text-sm text-muted-foreground">{mode === "change" && selected.engine !== "sigma" ? "Troca interna indisponível neste painel; destinos e modalidades ainda não foram validados." : panelCanTrySigma(selected) || panelCanConnect(selected) ? "Conecte este servidor em Painéis com usuário e senha." : "As ações deste tipo de painel ainda não foram validadas."}</p>}
    </>}
    <Button variant="outline" asChild><Link to="/paineis">Gerenciar conexões</Link></Button>
  </div>;
}
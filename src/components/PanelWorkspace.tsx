import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { sigmaServerChange } from "@/lib/sigma-browser";
import { resolvePlaylistPanel } from "@/lib/panel-playlist-origin";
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
  const authorize = useServerFn(prepareSigmaServerChange);
  const [origin, setOrigin] = useState<{ url: string; id?: string; error?: string } | null>(null);
  const [id, setId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [sourceUrls, setSourceUrls] = useState("");
  const available = query.data.filter((server) => mode === "change" ? server.engine === "sigma" : true);
  const defaultServer = available.find((server) => sessions[server.id] || (panelCanConnect(server) && server.connected_at)) ?? available[0];
  const boundChange = mode === "change" && !!initialUrl;
  const selected = boundChange ? available.find((server) => origin?.url === initialUrl && server.id === origin.id) : available.find((server) => server.id === id) ?? defaultServer;
  useEffect(() => {
    if (!boundChange || !initialUrl) return;
    let alive = true;
    setOrigin(null);
    const ids = query.data.filter((server) => panelCanTrySigma(server) && sessions[server.id]).map((server) => server.id);
    const readOrigin = async (id: string) => {
      const session = sessions[id];
      if (!session) throw new Error("Conecte o painel de origem em Painéis.");
      const { origin } = await authorize({ data: { connectionId: id } });
      return { origin, token: session.token };
    };
    void resolvePlaylistPanel(initialUrl, ids, async (id, page, username) => {
      const { origin, token } = await readOrigin(id);
      return sigmaServerChange.customers(origin, token, page, username, "");
    }, async (id, customerId) => {
      const { origin, token } = await readOrigin(id);
      return sigmaServerChange.playlist(origin, token, customerId);
    }, (id) => query.data.find((server) => server.id === id)?.name ?? "Painel").then((id) => { if (alive) setOrigin({ url: initialUrl, id }); }, (error) => {
      if (alive) setOrigin({ url: initialUrl, error: error instanceof Error ? error.message : "Não foi possível verificar o painel de origem." });
    });
    return () => { alive = false; };
  }, [boundChange, initialUrl, query.data, sessions, authorize]);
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
        {(boundChange ? selected ? [selected] : [] : available).map((server) => <Button key={server.id} disabled={boundChange || mode === "import" && server.id === sourceId} variant={selected?.id === server.id ? "default" : "outline"} aria-pressed={selected?.id === server.id} onClick={() => setId(server.id)} className="h-auto min-h-10 max-w-full whitespace-normal text-left">
          <span className="min-w-0 break-words">{server.name}<span className="ml-2 text-xs opacity-70">{PANEL_CATALOG.find((engine) => engine.id === server.engine)?.name}</span></span>
        </Button>)}
      </div>
    </div>
    {boundChange && !selected && <p role={origin?.error ? "alert" : "status"} className="text-sm text-muted-foreground">{origin?.url === initialUrl && origin.error ? origin.error : "Verificando o painel da lista atual…"}</p>}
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
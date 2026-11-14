import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { sigmaServerChange } from "@/lib/sigma-browser";
import { AmbiguousPlaylistPanelError, resolvePlaylistPanel } from "@/lib/panel-playlist-origin";
import { panelCanConnect, panelCanTrySigma, panelConnectionUnavailable, PANEL_CATALOG } from "@/lib/panels";
import { usePanelSessions } from "@/components/PanelSessions";
import { SigmaMigration } from "@/components/SigmaMigration";
import { ProgestorMigration } from "@/components/ProgestorMigration";
import { PanelServerChange } from "@/components/PanelServerChange";
import { PanelMigrationSource } from "@/components/PanelMigrationSource";
import { ArrowUpRight, CheckCircle2, Link2, Server } from "lucide-react";
import { TransferConnection, TransferSectionTitle } from "@/components/PanelTransferVisuals";
import { useTransferScroll } from "@/hooks/use-transfer-scroll";

export function PanelWorkspace({ userId, mode, initialUrl, playlistOnly = false, onMigrated }: {
  userId: string; mode: "import" | "change"; initialUrl?: string;
  playlistOnly?: boolean;
  onMigrated?: (url: string, name: string) => void;
}) {
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const authorize = useServerFn(prepareSigmaServerChange);
  const [origin, setOrigin] = useState<{ url: string; id?: string; error?: string; candidates?: string[] } | null>(null);
  const [id, setId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [sourceUrls, setSourceUrls] = useState("");
  const flow = useTransferScroll();
  const available = query.data.filter((server) => mode === "change" ? server.engine === "sigma" : true);
  const defaultServer = available.find((server) => !panelConnectionUnavailable(server) && (sessions[server.id] || (panelCanConnect(server) && server.connected_at))) ?? available.find((server) => !panelConnectionUnavailable(server)) ?? available[0];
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
      if (alive) setOrigin({ url: initialUrl, error: error instanceof Error ? error.message : "Não foi possível verificar o painel de origem.",
        ...(error instanceof AmbiguousPlaylistPanelError ? { candidates: error.connectionIds } : {}) });
    });
    return () => { alive = false; };
  }, [boundChange, initialUrl, query.data, sessions, authorize]);
  const session = selected ? sessions[selected.id] : undefined;
  const source = playlistOnly ? undefined : query.data.find((server) => server.id === sourceId);
  const importUrls = playlistOnly ? initialUrl || "" : sourceUrls || initialUrl || "";
  return <div ref={flow.ref} className="transfer-workspace">
    {mode === "import" && !playlistOnly && <section className="space-y-4 border-b">
      <TransferSectionTitle number="01">Servidor de origem</TransferSectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="group" aria-label="Servidores de origem">
        <Button className="transfer-choice" variant="outline" aria-pressed={!sourceId} onClick={() => { setSourceId(""); setSourceUrls(""); flow.advance("destination"); }}><Link2 className="text-primary" /><span>Link M3U</span>{!sourceId && <CheckCircle2 className="ml-auto" />}</Button>
        {query.data.map((server) => <Button className="transfer-choice" key={server.id} disabled={server.id === selected?.id || !!panelConnectionUnavailable(server)} aria-pressed={sourceId === server.id} variant="outline" onClick={() => { setSourceId(server.id); setSourceUrls(""); flow.advance("source"); }}><Server className="text-muted-foreground" /><span className="min-w-0 break-words">{server.name}{panelConnectionUnavailable(server) && <span className="block text-xs font-normal">Sem integração</span>}</span>{sourceId === server.id && <CheckCircle2 className="ml-auto" />}</Button>)}
      </div>
      {source && <div data-transfer-target="source"><PanelMigrationSource key={source.id} server={source} {...(sessions[source.id] ? { session: sessions[source.id] } : {})} onSelected={(urls) => { setSourceUrls(urls); if (urls) flow.advance("destination"); }} /></div>}
    </section>}
    <div data-transfer-target="destination" className="transfer-destination space-y-4">
      <TransferSectionTitle number={mode === "change" || playlistOnly ? "01" : "02"}>{mode === "change" ? "Painel do cliente" : "Painel que receberá os clientes"}</TransferSectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="group" aria-label="Painéis">
        {(boundChange ? selected ? [selected] : [] : available).map((server) => <Button key={server.id} disabled={boundChange || !!panelConnectionUnavailable(server) || mode === "import" && server.id === sourceId} variant="outline" aria-pressed={selected?.id === server.id} onClick={() => { setId(server.id); flow.advance("operation"); }} className="transfer-choice">
          <Server className="text-primary" /><span className="min-w-0 break-words">{server.name}<span className="block text-xs font-normal text-muted-foreground">{panelConnectionUnavailable(server) ? "Sem integração" : PANEL_CATALOG.find((engine) => engine.id === server.engine)?.name}</span></span>{selected?.id === server.id && <CheckCircle2 className="ml-auto" />}
        </Button>)}
      </div>
      {boundChange && origin?.url === initialUrl && !selected && origin.candidates && <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{origin.error} A troca continuará somente dentro do painel escolhido.</p>
        <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Painéis encontrados para este cliente">
          {available.filter((server) => origin.candidates?.includes(server.id) && sessions[server.id]).map((server) => <Button key={server.id} type="button" variant="outline" className="transfer-choice" onClick={() => {
            setOrigin({ url: initialUrl, id: server.id }); flow.advance("operation");
          }}><Server className="text-primary" /><span className="min-w-0 break-words">{server.name}<span className="block text-xs font-normal text-muted-foreground">{server.panel_url}</span></span></Button>)}
        </div>
      </div>}
    </div>
    {boundChange && !selected && !origin?.candidates && <p role={origin?.error ? "alert" : "status"} className="text-sm text-muted-foreground">{origin?.url === initialUrl && origin.error ? origin.error : "Verificando o painel da lista atual…"}</p>}
    {!available.length && <p className="text-sm text-muted-foreground">{mode === "change" ? "Nenhum painel Sigma cadastrado para troca." : "Nenhum servidor cadastrado."}</p>}
    {selected && <>
      <div data-transfer-target="operation"><TransferConnection name={selected.name} engine={PANEL_CATALOG.find((engine) => engine.id === selected.engine)?.name} /></div>
      {panelCanTrySigma(selected) && session ? mode === "change"
        ? <PanelServerChange key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrl } : {})} {...(onMigrated ? { onMigrated } : {})} />
        : sourceId && !sourceUrls ? <p className="text-sm text-muted-foreground">Selecione os clientes de origem e prepare as listas.</p>
          : <SigmaMigration key={`${selected.id}:${importUrls}`} connectionId={selected.id} connectionName={selected.name} session={session} initialUrls={importUrls} playlistOnly={playlistOnly} {...(onMigrated ? { onMigrated } : {})} />
        : panelCanConnect(selected) && selected.connected_at && mode === "import"
          ? sourceId && !sourceUrls ? <p className="text-sm text-muted-foreground">Selecione os clientes de origem e prepare as listas.</p> : <ProgestorMigration key={`${selected.id}:${importUrls}`} connectionId={selected.id} connectionName={selected.name} initialUrls={importUrls} playlistOnly={playlistOnly} {...(onMigrated ? { onMigrated } : {})} />
          : <p className="text-sm text-muted-foreground">{mode === "change" && selected.engine !== "sigma" ? "Troca interna indisponível neste painel; destinos e modalidades ainda não foram validados." : panelCanTrySigma(selected) || panelCanConnect(selected) ? "Conecte este servidor em Painéis com usuário e senha." : panelConnectionUnavailable(selected)}</p>}
    </>}
    <div className="mt-5 border-t pt-4"><Button variant="ghost" asChild><Link to="/paineis"><Server className="size-4" />Gerenciar conexões<ArrowUpRight className="size-4" /></Link></Button></div>
  </div>;
}
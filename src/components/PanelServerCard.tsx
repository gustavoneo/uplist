import { Cable, Check, Clock3, Coins, ExternalLink, RefreshCw, Search, Server, Trash2, Unplug, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PANEL_CATALOG, panelCanConnect, panelCanTrySigma, type PanelServer } from "@/lib/panels";
import type { PanelHealth } from "@/lib/panel-recovery";
import type { SigmaSession } from "@/lib/sigma-browser";

export function PanelServerCard({ server, session, health, busy, onOpen, onRefresh, onDisconnect, onRemove }: {
  server: PanelServer; session?: SigmaSession | undefined; health?: PanelHealth | undefined; busy: boolean;
  onOpen: () => void; onRefresh: () => void; onDisconnect: () => void; onRemove: () => void;
}) {
  const saved = !!session || !!server.connected_at;
  const checking = health?.status === "checking";
  const status = health?.status === "expired" ? "Sessão expirada" : !saved ? "Desconectado" : checking ? "Reconectando…" : health?.status === "active" ? "Ativo" : health?.status === "unavailable" ? "Sem comunicação" : "Conexão salva";
  const ready = panelCanConnect(server) || panelCanTrySigma(server);
  return <article className="panel-server-card min-w-0 overflow-hidden rounded-3xl border bg-card text-card-foreground">
    <header className="panel-server-heading flex flex-wrap items-center justify-between gap-3 px-5 py-5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="panel-server-emblem grid size-11 shrink-0 place-items-center rounded-xl border"><Server className="size-5" /></span>
        <div className="min-w-0"><h2 className="break-words text-base font-extrabold tracking-normal">{server.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"><span>{PANEL_CATALOG.find((p) => p.id === server.engine)?.name}</span><span className={health?.status === "active" ? "panel-server-online flex items-center gap-1" : "flex items-center gap-1"}>{health?.status === "active" && <Check className="size-3" />}{status}</span></div>
        </div>
      </div>
      <TooltipProvider delayDuration={150}><div className="flex shrink-0 gap-1">
        {saved && <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8 rounded-full" size="icon" variant="ghost" aria-label={`Reconectar ${server.name}`} disabled={busy || checking} onClick={onRefresh}><RefreshCw className={checking ? "animate-spin motion-reduce:animate-none" : ""} /></Button></TooltipTrigger><TooltipContent>Reconectar</TooltipContent></Tooltip>}
        <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8 rounded-full" size="icon" variant="ghost" asChild><a href={server.panel_url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir painel ${server.name}`}><ExternalLink /></a></Button></TooltipTrigger><TooltipContent>Abrir painel</TooltipContent></Tooltip>
        {saved && <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8 rounded-full" size="icon" variant="ghost" aria-label={`Desconectar ${server.name}`} disabled={busy || checking} onClick={onDisconnect}><Unplug /></Button></TooltipTrigger><TooltipContent>Desconectar</TooltipContent></Tooltip>}
        <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8 rounded-full" size="icon" variant="ghost" aria-label={`Remover ${server.name}`} disabled={busy} onClick={onRemove}><Trash2 /></Button></TooltipTrigger><TooltipContent>Remover servidor</TooltipContent></Tooltip>
      </div></TooltipProvider>
    </header>
    <div className="space-y-5 px-5 pb-5 pt-4">
      <div className="space-y-2 border-b pb-4"><p className="text-xs font-semibold uppercase text-muted-foreground">URL principal</p><a className="block break-all rounded-xl border bg-field px-3 py-2 font-mono text-xs text-primary" href={server.panel_url} target="_blank" rel="noopener noreferrer">{server.panel_url}</a></div>
      <div className="grid grid-cols-2 gap-4 border-b pb-4 text-sm"><div className="min-w-0"><p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Usuário</p><p className="break-all font-mono text-xs">{health?.username || "—"}</p></div><div><p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Senha</p><p className="text-xs text-muted-foreground">Não armazenada</p></div></div>
      <dl className="grid grid-cols-3 gap-3 py-1">
        <div><dt className="flex items-center gap-1 text-[10px] uppercase text-muted-foreground"><Users className="size-3" />Clientes</dt><dd className="mt-2 font-bold text-primary">{health?.total ?? "—"}</dd></div>
        <div><dt className="flex items-center gap-1 text-[10px] uppercase text-muted-foreground"><Coins className="size-3" />Créditos</dt><dd className="mt-2 break-all font-bold text-success">{(health?.balance ?? session?.balance) || "—"}</dd></div>
        <div><dt className="flex items-center gap-1 text-[10px] uppercase text-muted-foreground"><Clock3 className="size-3" />Última sync</dt><dd className="mt-2 text-[10px]">{health?.checkedAt ? <><span className="block">{new Date(health.checkedAt).toLocaleDateString("pt-BR")}</span><span className="text-muted-foreground">{new Date(health.checkedAt).toLocaleTimeString("pt-BR")}</span></> : "—"}</dd></div>
      </dl>
      {health?.message && <p role="alert" className="break-words text-xs text-destructive">{health.message}</p>}
      <footer className="border-t pt-3"><Button variant="outline" className="w-full border-primary/20 bg-primary/5 text-primary" disabled={busy || !ready || checking} onClick={onOpen}>{saved && health?.status !== "expired" ? <Search /> : <Cable />}{saved && health?.status !== "expired" ? "Linhas / Clientes" : "Conectar conta"}</Button></footer>
    </div>
  </article>;
}
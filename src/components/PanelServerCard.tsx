import { useState } from "react";
import { ArrowUpRight, Cable, Check, Clock3, Coins, ExternalLink, Eye, EyeOff, Globe, LockKeyhole, Pause, Play, Pencil, RefreshCw, Search, Server, Trash2, Unplug, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PANEL_CATALOG, panelConnectionUnavailable, type PanelServer } from "@/lib/panels";
import type { PanelHealth } from "@/lib/panel-recovery";
import type { SigmaSession } from "@/lib/sigma-browser";
import { syncCountdown } from "@/lib/panel-sync";

export function PanelServerCard({ server, session, health, busy, syncPaused = false, syncRemaining = 0, onToggleSync, onConnect, onConnectToken, onOpen, onRefresh, onDisconnect, onRemove }: {
  server: PanelServer; session?: SigmaSession | undefined; health?: PanelHealth | undefined; busy: boolean;
  onConnect: (username: string, password: string) => Promise<void>;
  onConnectToken?: (token: string) => Promise<void>;
  syncPaused?: boolean; syncRemaining?: number; onToggleSync?: () => void;
  onOpen: () => void; onRefresh: () => void; onDisconnect: () => void; onRemove: () => void;
}) {
  const [username, setUsername] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [accessMode, setAccessMode] = useState<"password" | "token">("password");
  const [token, setToken] = useState("");
  const tokenMode = server.engine === "sigma" && accessMode === "token" && !!onConnectToken;
  const [showPassword, setShowPassword] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const currentUsername = username ?? session?.username ?? server.saved_username ?? health?.username ?? "";
  const saved = !!session || !!server.connected_at;
  const checking = health?.status === "checking";
  const unavailable = panelConnectionUnavailable(server);
  const status = unavailable ? "Sem integração" : health?.status === "expired" ? "Sessão expirada" : !saved ? "Desconectado" : checking ? "Reconectando…" : health?.status === "active" ? "Ativo" : health?.status === "unavailable" ? "Sem comunicação" : "Conexão salva";
  const ready = !unavailable;
  return <article className="panel-server-card flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground" data-status={health?.status ?? (saved ? "saved" : "disconnected")}>
    <header className="panel-server-heading flex flex-wrap items-center justify-between gap-3 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="panel-server-emblem grid size-12 shrink-0 place-items-center rounded-lg"><Server className="size-6" /></span>
        <div className="min-w-0"><p className="mb-1 text-xs font-semibold text-muted-foreground">{PANEL_CATALOG.find((p) => p.id === server.engine)?.name}</p><h2 className="break-words text-lg font-extrabold tracking-normal">{server.name}</h2>
        </div>
      </div>
      <span className={`panel-server-status flex max-w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${health?.status === "active" ? "text-success" : health?.status === "expired" || health?.status === "unavailable" ? "text-destructive" : "text-muted-foreground"}`}>{health?.status === "active" ? <Check className="size-3.5 shrink-0" /> : <span className="size-1.5 shrink-0 rounded-full bg-current" />}{status}</span>
    </header>
      <TooltipProvider delayDuration={150}><div className="panel-server-toolbar mx-5 flex flex-wrap items-center gap-1 border-b pb-3 sm:mx-6">
        <span className="mr-auto text-xs text-muted-foreground">Conexão</span>
        {ready && saved && onToggleSync && <Tooltip><TooltipTrigger asChild><Button className="size-8 text-warning" size="icon" variant="ghost" aria-label={`${syncPaused ? "Retomar" : "Pausar"} sincronização de ${server.name}`} onClick={onToggleSync}>{syncPaused ? <Play /> : <Pause />}</Button></TooltipTrigger><TooltipContent>{syncPaused ? "Retomar sincronização" : "Pausar sincronização"}</TooltipContent></Tooltip>}
        {saved && <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8" size="icon" variant="ghost" aria-label={`Editar acesso de ${server.name}`} disabled={busy || !ready} onClick={() => setEditing((value) => !value)}><Pencil /></Button></TooltipTrigger><TooltipContent>Editar acesso</TooltipContent></Tooltip>}
        {saved && <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8" size="icon" variant="ghost" aria-label={`Reconectar ${server.name}`} disabled={busy || checking || !ready || syncRemaining > 0} onClick={onRefresh}><RefreshCw className={checking ? "animate-spin motion-reduce:animate-none" : ""} /></Button></TooltipTrigger><TooltipContent>{syncRemaining > 0 ? `Disponível em ${syncCountdown(syncRemaining)}` : "Atualizar conexão"}</TooltipContent></Tooltip>}
        <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8" size="icon" variant="ghost" asChild><a href={server.panel_url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir painel ${server.name}`}><ExternalLink /></a></Button></TooltipTrigger><TooltipContent>Abrir painel</TooltipContent></Tooltip>
        {saved && <Tooltip><TooltipTrigger asChild><Button className="panel-server-icon size-8" size="icon" variant="ghost" aria-label={`Desconectar ${server.name}`} disabled={busy || checking} onClick={onDisconnect}><Unplug /></Button></TooltipTrigger><TooltipContent>Desconectar</TooltipContent></Tooltip>}
        <Tooltip><TooltipTrigger asChild><Button className="size-8 text-destructive" size="icon" variant="ghost" aria-label={`Remover ${server.name}`} disabled={busy} onClick={onRemove}><Trash2 /></Button></TooltipTrigger><TooltipContent>Remover servidor</TooltipContent></Tooltip>
      </div></TooltipProvider>
    <div className="flex flex-1 flex-col gap-5 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
      <div className="flex min-w-0 items-center gap-3"><Globe className="size-4 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="mb-1 text-xs text-muted-foreground">URL principal</p><a className="break-all font-mono text-xs font-medium text-foreground transition-colors hover:text-primary" href={server.panel_url} target="_blank" rel="noopener noreferrer">{server.panel_url}</a></div><ArrowUpRight className="size-4 shrink-0 text-muted-foreground" /></div>
      {unavailable ? <p role="status" className="border-b pb-4 text-sm text-muted-foreground">{unavailable}</p> : saved && !editing ? <div className="grid grid-cols-2 gap-4 border-b pb-5"><div><p className="mb-2 text-xs text-muted-foreground">Usuário</p><p className="break-all text-sm font-semibold">{currentUsername || "—"}</p></div><div><p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><LockKeyhole className="size-3" />Senha</p><p className="break-words text-sm font-semibold">{server.has_credentials ? "••••••••" : "Não armazenada"}</p></div></div> : <form className="space-y-3 border-b pb-4" onSubmit={async (event) => {
        event.preventDefault();
        if (busy || connecting || checking || syncRemaining > 0 || !ready || (tokenMode ? !token.trim() : !currentUsername.trim() || !password)) return;
        setConnecting(true); setError("");
        try {
          if (tokenMode && onConnectToken) { await onConnectToken(token); setUsername(null); }
          else await onConnect(currentUsername.trim(), password);
          setEditing(false);
        }
        catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível conectar."); }
        finally { setToken(""); setPassword(""); setShowPassword(false); setConnecting(false); }
      }}>
        {server.engine === "sigma" && onConnectToken && <div role="group" aria-label="Forma de acesso" className="flex gap-2">
          <Button type="button" className="min-w-0 flex-1 whitespace-normal" variant={accessMode === "password" ? "secondary" : "ghost"} disabled={busy || connecting} onClick={() => { setAccessMode("password"); setToken(""); setError(""); }}>Usuário e senha</Button>
          <Button type="button" className="min-w-0 flex-1 whitespace-normal" variant={accessMode === "token" ? "secondary" : "ghost"} disabled={busy || connecting} onClick={() => { setAccessMode("token"); setPassword(""); setError(""); }}><LockKeyhole className="size-4 shrink-0" />Conectar com token</Button>
        </div>}
        {tokenMode ? <div className="space-y-3">
          <Label htmlFor={`panel-token-${server.id}`}>Token da sessão</Label>
          <Input id={`panel-token-${server.id}`} type="password" value={token} onChange={(event) => setToken(event.target.value)} maxLength={16000} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy || connecting || checking} required />
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer py-2 font-semibold text-foreground">Como copiar o token do painel</summary>
            <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
              <li>Em um computador, abra o painel pelo ícone de abrir e entre normalmente, concluindo a verificação humana.</li>
              <li>Pressione F12 (ou Ctrl + Shift + I). Abra Application / Aplicativo → Local Storage e selecione o endereço do painel.</li>
              <li>Procure token ou auth_token. Copie somente o valor, sem aspas nem Bearer. Não copie cap-token: ele é apenas da verificação humana.</li>
              <li>Se não encontrar, abra Network / Rede antes de entrar. Após o login, selecione a requisição auth/login → Response / Resposta e copie o valor de token ou data.token.</li>
              <li>Cole acima e escolha Conectar conta. Confira o usuário confirmado antes de usar o painel.</li>
            </ol>
            <p className="mt-3">No celular, use um computador para obter o token e transfira-o de forma privada para o aparelho onde usará o UpLIST.</p>
          </details>
          <p className="text-xs leading-relaxed text-muted-foreground">A conexão fica salva nesta conta e neste navegador enquanto o painel aceitar a sessão. Ao expirar, ser revogada ou limpar os dados do navegador, será necessário copiar outro token. Não compartilhe: ele dá acesso ao painel.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">O token não remove bloqueios de rede ou da Cloudflare. Se o painel recusar a consulta, solicite ao administrador um endereço autorizado para integração.</p>
        </div> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="min-w-0 space-y-2"><Label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor={`panel-user-${server.id}`}>Usuário</Label><Input id={`panel-user-${server.id}`} value={currentUsername} onChange={(event) => setUsername(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy || connecting || checking || !ready} required /></div>
          <div className="min-w-0 space-y-2"><Label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor={`panel-password-${server.id}`}>Senha</Label><div className="relative"><Input className="pr-10" id={`panel-password-${server.id}`} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy || connecting || checking || !ready} required /><Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 size-9 text-muted-foreground" aria-label={`${showPassword ? "Ocultar" : "Mostrar"} senha de ${server.name}`} title={showPassword ? "Ocultar senha" : "Mostrar senha"} disabled={busy || connecting || !ready} onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? <EyeOff /> : <Eye />}</Button></div></div>
        </div>}
        {server.has_credentials && !tokenMode && <p className="text-xs text-success">Senha salva com proteção</p>}
        {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
        <Button type="submit" variant="outline" className="w-full" disabled={busy || connecting || checking || syncRemaining > 0 || !ready || (tokenMode ? !token.trim() : !currentUsername.trim() || !password)}><Cable />{connecting ? "Conectando…" : saved ? "Conectar novamente" : "Conectar conta"}</Button>
      </form>}
      <dl className="panel-server-metrics grid grid-cols-3 gap-3 py-1">
        <div className="min-w-0"><dt className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" />Clientes</dt><dd className="mt-2 break-all text-2xl font-extrabold tabular-nums text-primary">{health?.total ?? "—"}</dd></div>
        <div className="min-w-0"><dt className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><Coins className="size-3.5" />Créditos</dt><dd className="mt-2 break-all text-2xl font-extrabold tabular-nums text-success">{(health?.balance ?? session?.balance) || "—"}</dd></div>
        <div className="min-w-0"><dt className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Última sync</dt><dd className="mt-2 text-xs font-semibold tabular-nums">{health?.checkedAt ? <><span className="block">{new Date(health.checkedAt).toLocaleDateString("pt-BR")}</span><span className="mt-1 block text-muted-foreground">{new Date(health.checkedAt).toLocaleTimeString("pt-BR")}</span></> : "—"}</dd></div>
      </dl>
      {health?.message && <p role="alert" className="break-words text-xs text-destructive">{health.message}</p>}
      <footer className="mt-auto space-y-3 border-t pt-3">
        {ready && <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Clock3 className="size-3.5 shrink-0" /><span>{syncRemaining > 0 ? "Próxima sincronização em" : "Sincronização disponível"}</span>{syncRemaining > 0 && <strong className="ml-auto font-mono text-sm tabular-nums text-primary">{syncCountdown(syncRemaining)}</strong>}</p>}
        {ready && saved && onToggleSync && <Button variant="ghost" className={`h-auto min-h-9 w-full justify-start whitespace-normal px-2 text-xs ${syncPaused ? "text-warning" : "text-muted-foreground"}`} onClick={onToggleSync}>{syncPaused ? <Pause /> : <RefreshCw className={checking ? "animate-spin motion-reduce:animate-none" : "text-success"} />}{syncPaused ? "Sync automática pausada" : checking ? "Sincronizando…" : "Sync automática ativa"}<span className="ml-auto shrink-0 text-[10px] text-muted-foreground">30 min</span></Button>}
        {saved && health?.status !== "expired" && <Button className="h-10 w-full rounded-lg" disabled={busy || connecting || !ready || checking} onClick={onOpen}><Search />Linhas / Clientes<ArrowUpRight className="ml-auto" /></Button>}
      </footer>
    </div>
  </article>;
}
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRightLeft, Copy, ChevronLeft, ChevronRight, RefreshCw, Search, Users, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { prepareSigmaServerChange } from "@/lib/panels.functions";
import { sigmaMigration, sigmaServerChange, type SigmaSession } from "@/lib/sigma-browser";
import { canMoveCustomer } from "@/lib/panel-capabilities";
import { currentPanelServer } from "@/lib/panel-current-server";
import { playlistIdentity } from "@/lib/migration-targets";
import type { X3Customer, X3Server } from "@/lib/x3";
import { MigrationTVSend } from "@/components/MigrationTVSend";
import { TransferActivity, TransferSectionTitle, TransferSteps } from "@/components/PanelTransferVisuals";
import { useTransferScroll } from "@/hooks/use-transfer-scroll";

type Result = { state: "ok" | "uncertain"; message: string; url: string | null };
export function PanelServerChange({ connectionId, session, initialUrl = "", onMigrated }: {
  connectionId: string; session: SigmaSession; initialUrl?: string;
  onMigrated?: (url: string, name: string) => void;
}) {
  const preflight = useServerFn(prepareSigmaServerChange);
  const [servers, setServers] = useState<X3Server[]>([]);
  const [customers, setCustomers] = useState<X3Customer[]>([]);
  const [page, setPage] = useState(1), [pages, setPages] = useState(1);
  const [username, setUsername] = useState(() => { try { return new URL(initialUrl).searchParams.get("username") ?? ""; } catch { return ""; } });
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [plan, setPlan] = useState("");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [originals, setOriginals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [review, setReview] = useState(false), [done, setDone] = useState(0);
  const lock = useRef(false);
  const flow = useTransferScroll();
  const identity = playlistIdentity(initialUrl);
  const authorize = async () => (await preflight({ data: { connectionId } })).origin;
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir."); }
    finally { lock.current = false; setBusy(false); }
  };
  const search = async (next: number, isActive: () => boolean = () => true) => {
    const origin = await authorize();
    const result = await sigmaServerChange.customers(origin, session.token, next, identity?.username ?? username, initialUrl ? "" : source);
    const verified: X3Customer[] = [];
    if (initialUrl) {
      const unique = new Map<string, X3Customer>();
      let current = result;
      for (let currentPage = 1; currentPage <= current.lastPage; currentPage++) {
        if (currentPage > 1) current = await sigmaServerChange.customers(origin, session.token, currentPage, identity?.username ?? "", "");
        if (!isActive()) return;
        for (const customer of current.customers) {
          if (customer.username === identity?.username) unique.set(customer.id, customer);
        }
      }
      if (unique.size > 1) throw new Error("Mais de um cliente corresponde ao usuário da lista neste painel. Confira o cliente no painel antes de trocar.");
      verified.push(...unique.values());
    }
    if (!isActive()) return;
    setCustomers(initialUrl ? verified : result.customers); setPage(initialUrl ? 1 : next); setPages(initialUrl ? 1 : result.lastPage); setPicked([]); setReview(false);
  };
  const loadDestinations = async (isActive: () => boolean = () => true) => {
    const list = await sigmaMigration.servers(await authorize(), session.token);
    if (!isActive()) return;
    // Publish servers before looking up plans: a failed plan request must not erase valid destinations.
    setServers(list); setPlan(""); setReview(false);
    const single = !initialUrl && list.length === 1 ? list[0] : undefined;
    setDestination(single?.id ?? "");
    if (single && !single.packages.length) {
      const packages = await sigmaMigration.packages(await authorize(), session.token, single.id);
      if (isActive()) setServers((all) => all.map((server) => server.id === single.id ? { ...server, packages } : server));
    }
  };
  useEffect(() => {
    let alive = true;
    // Initial reads own their lifecycle, not the action mutex: effect cleanup/replay
    // must not skip the replacement load or let an old connection publish data.
    lock.current = true; setBusy(true); setError("");
    setServers([]); setCustomers([]); setSource(""); setDestination(""); setPlan("");
    setPicked([]); setReview(false); setResults({}); setOriginals({});
    void Promise.allSettled([
      search(1, () => alive),
      loadDestinations(() => alive),
    ]).then((reads) => {
      if (!alive) return;
      const failed = reads.find((read) => read.status === "rejected");
      if (failed?.status === "rejected") setError(failed.reason instanceof Error ? failed.reason.message : "Não foi possível carregar os destinos.");
      lock.current = false; setBusy(false);
    });
    return () => { alive = false; lock.current = false; };
  }, [connectionId, session.token, initialUrl]);
  const selected = customers.filter((customer) => picked.includes(customer.id));
  const eligible = selected.length > 0 && selected.every((customer) => !results[customer.id] && canMoveCustomer(customer, destination, plan, servers));
  const destName = servers.find((server) => server.id === destination)?.name ?? "";
  const plans = servers.find((server) => server.id === destination)?.packages ?? [];
  const shown = customers.filter((customer) => [customer.name, customer.username, customer.notes].join(" ").toLowerCase().includes(filter.toLowerCase()));
  const detectedSource = initialUrl ? currentPanelServer(customers, servers) : "";
  return <section ref={flow.ref} className="transfer-form space-y-5">
    <TransferSteps labels={["Clientes", "Destino", "Confirmação"]} active={review ? 2 : picked.length ? 1 : 0} />
    <>
      <TransferSectionTitle number="01" detail={`${picked.length} selecionado(s)`}>Clientes do painel</TransferSectionTitle>
      <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => search(1)); }}>
        <Input className="min-w-0 flex-1" aria-label="Usuário no painel" placeholder="Buscar usuário ou nome" value={username} disabled={busy || !!initialUrl} onChange={(e) => setUsername(e.target.value)} />
        <Select value={(initialUrl ? detectedSource : source) || "all"} disabled={busy || !!initialUrl} onValueChange={(id) => setSource(id === "all" ? "" : id)}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Servidor atual"><SelectValue placeholder="Servidor atual" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Todos os servidores</SelectItem>{servers.map((server) => <SelectItem key={server.id} value={server.id}>{server.name}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="submit" disabled={busy}><Search className="size-4" />Buscar</Button>
      </form>
      <TransferSectionTitle number="02">Destino da troca</TransferSectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select value={destination} disabled={busy || !servers.length} onValueChange={(id) => {
          setDestination(id); setPlan(""); setReview(false);
          const server = servers.find((item) => item.id === id);
          if (server && !server.packages.length) void run(async () => {
            const packages = await sigmaMigration.packages(await authorize(), session.token, id);
            setServers((all) => all.map((item) => item.id === id ? { ...item, packages } : item));
          });
        }}><SelectTrigger aria-label="Servidor de destino"><SelectValue placeholder="Servidor de destino" /></SelectTrigger>
          <SelectContent>{servers.map((server) => <SelectItem key={server.id} value={server.id}>{server.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={plan} disabled={busy || !plans.length} onValueChange={(id) => { setPlan(id); setReview(false); flow.advance("customers"); }}>
          <SelectTrigger aria-label="Plano de destino"><SelectValue placeholder="Plano / modalidade de destino" /></SelectTrigger>
          <SelectContent>{plans.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(() => loadDestinations())}><RefreshCw className="h-4 w-4" />Atualizar destinos</Button>
      {!busy && !servers.length && <p className="text-sm text-muted-foreground">O painel não retornou destinos para troca.</p>}
      {!busy && destination && !plans.length && <p className="text-sm text-muted-foreground">O painel não retornou planos para este destino.</p>}
      <div data-transfer-target="customers" className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm"><Checkbox disabled={busy} checked={shown.length > 0 && shown.filter((c) => !results[c.id]).every((c) => picked.includes(c.id))} onCheckedChange={(checked) => { setPicked(checked ? shown.filter((c) => !results[c.id]).map((c) => c.id) : []); setReview(false); }} />Selecionar página</label>
        <div className="flex items-center gap-2"><Button size="icon" variant="outline" aria-label="Página anterior" disabled={busy || page <= 1} onClick={() => void run(() => search(page - 1))}><ChevronLeft className="h-4 w-4" /></Button><span className="text-sm">{page}/{pages}</span><Button size="icon" variant="outline" aria-label="Próxima página" disabled={busy || page >= pages} onClick={() => void run(() => search(page + 1))}><ChevronRight className="h-4 w-4" /></Button></div>
      </div>
      <Input aria-label="Filtrar clientes" placeholder="Nome, usuário ou observação" value={filter} disabled={busy} onChange={(e) => setFilter(e.target.value)} />
      <ul className="grid gap-3 lg:grid-cols-2">{shown.map((customer) => {
        const result = results[customer.id];
        return <li key={customer.id} className="transfer-customer min-w-0 space-y-2 text-sm">
          <label className="flex items-start gap-2"><Checkbox disabled={busy || !!result} checked={picked.includes(customer.id)} onCheckedChange={(checked) => { setPicked((ids) => checked ? [...ids, customer.id] : ids.filter((id) => id !== customer.id)); setReview(false); }} /><span className="min-w-0 break-words"><b>{customer.name || customer.username}</b> · {customer.username}<span className="block text-xs text-muted-foreground">{[customer.server, customer.status, customer.expiry, customer.notes].filter(Boolean).join(" · ")}</span></span></label>
          {result && <p className={result.state === "ok" ? "text-success" : "text-destructive"}>{result.message}</p>}
          {result?.url && (() => { const url = result.url; return <div className="space-y-2">
            <p className="break-all font-mono text-xs">{url}</p>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(url)}><Copy className="h-4 w-4" />Copiar lista</Button>
              {onMigrated && <Button size="sm" onClick={() => onMigrated(url, destName)}>Usar nova lista</Button>}
            </div>
          </div>; })()}
        </li>;
      })}</ul>
      {!busy && !shown.length && <div className="flex flex-col items-center gap-3 border-y py-10 text-muted-foreground"><Users className="size-8" /><p className="text-sm">Nenhum cliente encontrado.</p></div>}
      {busy && <Progress value={done / Math.max(1, selected.length) * 100} />}
      <div className="transfer-action-bar"><span className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4" />{picked.length} cliente(s) selecionado(s)</span><Button disabled={busy || !eligible} onClick={() => { setReview(true); flow.advance("review"); }}><ArrowRightLeft className="size-4" />Revisar troca · {picked.length}</Button></div>
      {review && <div data-transfer-target="review" className="transfer-review space-y-4"><h3 className="flex items-center gap-2 font-bold tracking-normal"><ShieldCheck className="size-5 text-warning" />Confirmar alteração</h3><p className="text-sm">Trocar {selected.length} cliente(s) para {destName} · {plans.find((item) => item.id === plan)?.name}. O painel pode debitar créditos conforme suas regras.</p>
        <div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy || !eligible} onClick={() => void run(async () => {
          setReview(false); setDone(0);
          for (const customer of selected) {
            if (initialUrl && customer.username !== identity?.username) throw new Error("O cliente não pertence à lista atual; troca bloqueada.");
            try {
              const oldUrl = customer.url ?? await sigmaServerChange.playlist(await authorize(), session.token, customer.id);
              const targetUrl = initialUrl || oldUrl;
              if (targetUrl) setOriginals((all) => ({ ...all, [customer.id]: targetUrl }));
            } catch { /* Playlist reads are optional; never guess a TV target. */ }
            const origin = await authorize();
            setResults((all) => ({ ...all, [customer.id]: { state: "uncertain", message: "Solicitação enviada; aguarde a confirmação.", url: null } }));
            try {
              const result = await sigmaServerChange.move(origin, session.token, customer, destination, plan, servers);
              let url = result.url;
              if (!url) { try { url = await sigmaServerChange.playlist(await authorize(), session.token, customer.id); } catch { /* move is not replayed */ } }
              setResults((all) => ({ ...all, [customer.id]: { state: "ok", message: url ? "Troca aceita pelo painel." : "Troca aceita, mas o painel não devolveu a lista. Confira no painel.", url } }));
            } catch {
              setResults((all) => ({ ...all, [customer.id]: { state: "uncertain", message: "Resultado não confirmado. Confira o cliente no painel antes de tentar novamente; não reenviamos a troca.", url: null } }));
              break;
            }
            setDone((value) => value + 1);
          }
          setPicked([]);
        })}>Confirmar troca</Button><Button variant="outline" disabled={busy} onClick={() => setReview(false)}>Cancelar</Button></div>
      </div>}
    </>
    {busy && <TransferActivity>Processando…</TransferActivity>}
    {error && <p role="alert" className="transfer-arrive rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
    <MigrationTVSend playlists={Object.entries(results).flatMap(([id, result]) => result.state === "ok" && result.url && originals[id] ? [{ oldUrl: originals[id] ?? "", url: result.url, name: destName || "Lista nova" }] : [])} />
  </section>;
}
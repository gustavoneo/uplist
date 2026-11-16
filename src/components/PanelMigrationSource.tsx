import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { getPanelCustomers, prepareSigmaMigration, prepareKofficeConnection } from "@/lib/panels.functions";
import { PANEL_PAGE_SIZE, panelCanConnect, panelCanTrySigma, panelConnectionUnavailable, type PanelCustomer, type PanelServer } from "@/lib/panels";
import { readKoffice } from "@/lib/koffice-browser";
import { readSigma, sigmaServerChange, type SigmaSession } from "@/lib/sigma-browser";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { savedSourceUrl } from "@/lib/migration-targets";
import { TransferActivity } from "@/components/PanelTransferVisuals";
import { Check, Copy, Loader2 } from "lucide-react";

export function PanelMigrationSource({ server, session, onSelected }: { server: PanelServer; session?: SigmaSession; onSelected: (urls: string) => void }) {
  const read = useServerFn(getPanelCustomers), prepare = useServerFn(prepareSigmaMigration), prepareOffice = useServerFn(prepareKofficeConnection);
  const [clients, , ready] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [directory, setDirectory] = useState<PanelCustomer[]>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loadingUrl, setLoadingUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const sourceRevision = useRef(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const lock = useRef(false);
  const connected = panelCanTrySigma(server) ? !!session : panelCanConnect(server) && !!server.connected_at;
  const filtered = useMemo(() => {
    const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    const term = normalize(search.trim());
    return directory.filter((row) => normalize(row.name ?? "").includes(term) || normalize(row.username).includes(term));
  }, [directory, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / PANEL_PAGE_SIZE));
  const rows = filtered.slice((page - 1) * PANEL_PAGE_SIZE, page * PANEL_PAGE_SIZE);
  useEffect(() => {
    let alive = true;
    sourceRevision.current++;
    setLoadingUrl(null); setCopied(null);
    setDirectory([]); setPage(1); setSearch(""); setPicked([]); setUrls({});
    if (!connected) return;
    setBusy(true); setError(""); onSelected("");
    void (async () => {
      const origin = session && panelCanTrySigma(server) ? (await prepare({ data: { connectionId: server.id } })).origin : undefined;
      const office = server.engine === "koffice" ? await prepareOffice({ data: { connectionId: server.id, migration: true } }) : null;
      if (office && !office.session) throw new Error("Conecte sua conta neste servidor.");
      const customers = new Map<string, PanelCustomer>();
      let next = 1, last = 1;
      do {
        if (!alive) return;
        const result = session && origin
          ? await readSigma(origin, session.token, next, "")
          : office?.session ? await readKoffice(office.session, next, "")
          : await read({ data: { connectionId: server.id, page: next, search: "" } });
        if (!alive) return;
        for (const customer of result.customers) customers.set(customer.id, customer);
        setDirectory([...customers.values()]);
        last = result.pages;
        next++;
      } while (next <= last);
    })().catch((e) => { if (alive) setError(e instanceof Error ? e.message : "Não foi possível carregar os clientes."); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; sourceRevision.current++; };
  }, [server.id, session?.token, connected]);
  const sourceUrl = (row: PanelCustomer) => urls[row.id] ?? row.url ?? savedSourceUrl(clients, row.username) ?? "";
  async function selectCustomer(row: PanelCustomer, checked: boolean) {
    setPicked((all) => checked ? [...all, row.id] : all.filter((id) => id !== row.id));
    onSelected(""); setCopied(null);
    if (!checked || sourceUrl(row) || !session || !panelCanTrySigma(server)) return;
    const revision = sourceRevision.current;
    setLoadingUrl(row.id); setError("");
    try {
      const { origin } = await prepare({ data: { connectionId: server.id } });
      if (revision !== sourceRevision.current) return;
      const url = await sigmaServerChange.playlist(origin, session.token, row.id);
      if (revision !== sourceRevision.current) return;
      if (!url) throw new Error(`O painel não devolveu a lista de ${row.username}. Cole o link M3U desse cliente para continuar.`);
      setUrls((all) => all[row.id] === undefined ? { ...all, [row.id]: url } : all);
    } catch (e) {
      if (revision === sourceRevision.current) setError(e instanceof Error ? e.message : "Não foi possível carregar a lista M3U. Cole o link para continuar.");
    } finally {
      if (revision === sourceRevision.current) setLoadingUrl(null);
    }
  }
  function changePage(next: number) { setPage(next); setPicked([]); onSelected(""); }
  if (!connected) return <p className="text-sm text-muted-foreground">{panelConnectionUnavailable(server) ?? "Conecte o servidor de origem em Painéis."}</p>;
  return <section className="transfer-form space-y-4">
    <Input aria-label="Buscar cliente de origem" placeholder="Nome ou usuário" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); setPicked([]); onSelected(""); }} />
    {rows.map((row) => <div key={row.id} className="transfer-customer space-y-3">
      <label className="flex gap-2 text-sm"><Checkbox disabled={busy || loadingUrl !== null} checked={picked.includes(row.id)} onCheckedChange={(checked) => { void selectCustomer(row, checked === true); }} /><span className="min-w-0 break-words">{row.name && <b className="block">{row.name}</b>}{row.username} · {row.expires || "—"} · {row.screens} telas</span></label>
      {picked.includes(row.id) && <div className="flex min-w-0 items-center gap-2" aria-busy={loadingUrl === row.id}>
        <Input className="min-w-0 flex-1" aria-label={`Lista de origem de ${row.username}`} placeholder={loadingUrl === row.id ? "Carregando lista M3U…" : "Link M3U de origem"} value={sourceUrl(row)} onChange={(e) => { setUrls((all) => ({ ...all, [row.id]: e.target.value })); setCopied(null); onSelected(""); }} />
        <Button size="icon" variant="outline" className="shrink-0" title={copied === row.id ? "Lista copiada" : "Copiar lista M3U"} aria-label={`Copiar lista M3U de ${row.username}`} disabled={!sourceUrl(row) || loadingUrl === row.id} onClick={() => {
          const revision = sourceRevision.current;
          void navigator.clipboard.writeText(sourceUrl(row)).then(() => { if (revision === sourceRevision.current) setCopied(row.id); }).catch(() => { if (revision === sourceRevision.current) setError("Não foi possível copiar a lista. Selecione o link e copie manualmente."); });
        }}>{loadingUrl === row.id ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : copied === row.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</Button>
      </div>}
    </div>)}
    {!busy && !error && !rows.length && <p className="text-sm text-muted-foreground">Nenhum cliente encontrado.</p>}
    <div className="flex items-center gap-2"><Button variant="outline" disabled={busy || page <= 1} onClick={() => changePage(page - 1)}>Anterior</Button><span>{page}/{pages}</span><Button variant="outline" disabled={busy || page >= pages} onClick={() => changePage(page + 1)}>Próxima</Button></div>
    <Button disabled={busy || loadingUrl !== null || !ready || !picked.length} onClick={() => {
      if (lock.current) return;
      lock.current = true; setBusy(true); setError("");
      void (async () => {
        const selected: string[] = [];
        for (const row of rows.filter((item) => picked.includes(item.id))) {
          let url = urls[row.id] ?? row.url ?? savedSourceUrl(clients, row.username);
          if (!url && session && panelCanTrySigma(server)) url = await sigmaServerChange.playlist((await prepare({ data: { connectionId: server.id } })).origin, session.token, row.id);
          if (!url) throw new Error(`O painel não devolveu a lista de ${row.username}. Cole o link M3U desse cliente para continuar.`);
          const parsed = new URL(url);
          if (!/^https?:$/.test(parsed.protocol)) throw new Error("Use listas HTTP ou HTTPS.");
          selected.push(url);
        }
        onSelected(selected.join("\n"));
      })().catch((e) => setError(e instanceof Error ? e.message : "Não foi possível preparar as listas."))
        .finally(() => { lock.current = false; setBusy(false); });
    }}>Preparar clientes selecionados · {picked.length}</Button>
    {busy && <TransferActivity>Carregando…</TransferActivity>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
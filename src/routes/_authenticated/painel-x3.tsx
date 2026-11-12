import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, CheckCircle2, Copy, Send, KeyRound, Loader2, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { dnsOf, swapDns } from "@/lib/dns";
import { sendPlaylistTo } from "@/lib/device-session";
import { findApp } from "@/lib/app-catalog";
import { isOwnCustomer, isX3Owner, newM3uAfterMigration, x3, X3_TOKEN_KEY, type X3Customer, type X3Item, type X3Server } from "@/lib/x3";

export const Route = createFileRoute("/_authenticated/painel-x3")({
  beforeLoad: ({ context }) => {
    const email = (context as { user?: { email?: string } }).user?.email;
    if (!isX3Owner(email)) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Painel X3 — Migração de servidores | UpLIST" },
      { name: "description", content: "Migração de clientes entre servidores do Painel X3 em lote." },
      { property: "og:title", content: "Painel X3 — UpLIST" },
      { property: "og:description", content: "Migre clientes do Painel X3 entre servidores." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PainelX3,
});

type Status = { state: "ok" | "err" | "run"; msg?: string; m3u?: string | null; server?: string | undefined };
const userOf = (url: string) => { try { return new URL(url).searchParams.get("username") ?? ""; } catch { return ""; } };
const sel = "h-10 w-full rounded-md border bg-background px-3 text-sm";

function PainelX3() {
  const [token, setToken, ready] = useCloudStore<string>(X3_TOKEN_KEY, "");
  const [draft, setDraft] = useState("");
  const [servers, setServers] = useState<X3Server[]>([]);
  const [customers, setCustomers] = useState<X3Customer[]>([]);
  const [page, setPage] = useState(1), [lastPage, setLastPage] = useState(1);
  const [username, setUsername] = useState(""), [fromServer, setFromServer] = useState("");
  const [toServer, setToServer] = useState(""), [packages, setPackages] = useState<X3Item[]>([]), [pkg, setPkg] = useState("");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [clients, setClients] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [sending, setSending] = useState<string | null>(null);
  const [loading, setLoading] = useState(false), [running, setRunning] = useState(false), [done, setDone] = useState(0);

  useEffect(() => { if (ready) setDraft(token); }, [ready, token]);
  useEffect(() => {
    if (!token) return;
    void search(1);
    x3.servers(token).then(setServers).catch((e: Error) => toast.error("Painel X3", { description: e.message }));
  }, [token]);
  useEffect(() => {
    setPkg(""); setPackages([]);
    if (!token || !toServer) return;
    const s = servers.find((x) => x.id === toServer);
    if (s?.packages.length) { setPackages(s.packages); return; }
    void x3.packages(token, toServer).then(setPackages);
  }, [toServer, token, servers]);

  const search = async (p = 1) => {
    setLoading(true);
    try {
      const r = await x3.customers(token, { page: p, username: username.trim(), serverId: fromServer });
      setCustomers(r.customers.filter(isOwnCustomer)); setLastPage(r.lastPage); setPage(p);
    } catch (e) { toast.error("Erro ao buscar clientes", { description: (e as Error).message }); }
    finally { setLoading(false); }
  };

  const saveToken = async () => {
    try { await x3.me(draft); setToken(draft.trim()); toast.success("Token do X3 conectado"); }
    catch (e) { toast.error("Token não aceito", { description: (e as Error).message }); }
  };

  const migrate = async () => {
    const ids = [...picked];
    if (!ids.length || !toServer || !pkg) { toast.error("Escolha clientes, servidor e plano"); return; }
    setRunning(true); setDone(0);
    for (const id of ids) {
      setStatus((s) => ({ ...s, [id]: { state: "run" } }));
      try {
        const reply = await x3.migrate(token, id, toServer, pkg);
        const m3u = await newM3uAfterMigration(token, id, reply);
        const user = customers.find((c) => c.id === id)?.username ?? "";
        const dns = m3u ? dnsOf(m3u) : null;
        if (dns && user && !await setClients((all) => all.map((cl) => ({ ...cl, playlists: cl.playlists.map((p) => userOf(p.url) === user ? { ...p, url: swapDns(p.url, p.url, dns) ?? p.url } : p) })))) throw new Error("Migração concluída, mas não salva na conta.");
        setStatus((s) => ({ ...s, [id]: { state: "ok", m3u, server: servers.find((x) => x.id === toServer)?.name } }));
      }
      catch (e) { setStatus((s) => ({ ...s, [id]: { state: "err", msg: (e as Error).message } })); }
      setDone((d) => d + 1);
    }
    setRunning(false); setPicked(new Set());
    toast.success("Migração concluída");
  };

  const devicesOf = (username: string) => clients.filter((cl) => cl.playlists.some((p) => userOf(p.url) === username));
  const sendTo = async (cl: Client, m3u: string, name: string) => {
    setSending(cl.id);
    try {
      const playlists = await sendPlaylistTo(cl, { id: "", name: name.trim() || "Lista nova", url: m3u, status: "active" });
      if (!await setClients((all) => all.map((x) => x.id === cl.id ? { ...x, playlists } : x))) throw new Error("Lista enviada à TV, mas não salva na conta.");
      toast.success(`Lista enviada para ${findApp(cl.appId)?.name ?? cl.appId}`);
    } catch (e) { toast.error("Não foi possível enviar", { description: (e as Error).message }); }
    finally { setSending(null); }
  };

  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const shown = customers.filter((c) => { const q = filter.trim().toLowerCase(); return !q || [c.name, c.username, c.notes].some((v) => v.toLowerCase().includes(q)); });
  const allPicked = customers.length > 0 && customers.every((c) => picked.has(c.id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">Painel X3</h1>
        <p className="text-sm text-muted-foreground">Migre clientes entre servidores do X3 em lote.</p>
      </div>

      <section className="rounded-2xl border bg-card p-4 space-y-2">
        <Label className="flex items-center gap-2"><KeyRound className="h-4 w-4" /> Token de acesso do X3</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="117591|..." />
          <Button onClick={saveToken} disabled={!draft.trim()}>Conectar</Button>
        </div>
        {token && <p className="text-xs text-success">Conectado · {servers.length} servidor(es)</p>}
      </section>

      {token && (
        <>
          <section className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div><Label>Usuário</Label><Input value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Usuário (busca no X3)" /></div>
            <div><Label>Servidor atual</Label>
              <select className={sel} value={fromServer} onChange={(e) => setFromServer(e.target.value)}>
                <option value="">Todos</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select></div>
            <Button onClick={() => search(1)} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Buscar</Button>
          </section>

          <section className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div><Label>Novo servidor</Label>
              <select className={sel} value={toServer} onChange={(e) => setToServer(e.target.value)}>
                <option value="">Escolha…</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select></div>
            <div><Label>Plano</Label>
              {packages.length || !toServer ? (
                <select className={sel} value={pkg} onChange={(e) => setPkg(e.target.value)} disabled={!toServer}>
                  <option value="">Escolha…</option>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              ) : <Input value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="Código do plano" />}
            </div>
            <Button onClick={migrate} disabled={running || !picked.size || !toServer || !pkg}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />} Migrar {picked.size || ""}
            </Button>
            {running && <Progress className="sm:col-span-3" value={(done / Math.max(1, picked.size)) * 100} />}
          </section>

          <section className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b p-3 text-sm">
              <label className="flex items-center gap-2 font-bold">
                <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(customers.map((c) => c.id)))} /> Selecionar página
              </label>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => search(page - 1)}>‹</Button>
                <span>{page}/{lastPage}</span>
                <Button size="sm" variant="outline" disabled={page >= lastPage || loading} onClick={() => search(page + 1)}>›</Button>
              </div>
            </div>
            <div className="border-b p-3"><Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar por nome, usuário ou observação" /></div>
            {shown.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Busque clientes para começar.</p> : (
              <ul className="divide-y">
                {shown.map((c) => {
                  const st = status[c.id];
                  return (
                    <li key={c.id} className="flex items-center gap-3 p-3 text-sm">
                      <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">{c.name && c.name !== c.username ? c.name : c.notes || c.username}</div>
                        {(c.name && c.name !== c.username) || c.notes ? <div className="truncate text-xs">Usuário: {c.username}{c.notes && c.name ? ` · ${c.notes}` : ""}</div> : null}
                        <div className="truncate text-xs text-muted-foreground">{[c.server, c.status, c.expiry].filter(Boolean).join(" · ")}</div>
                        {st?.state === "err" && <div className="text-xs text-destructive">{st.msg}</div>}
                        {st?.state === "ok" && !st.m3u && <div className="text-xs text-muted-foreground">Migrado. O X3 não devolveu a nova lista.</div>}
                        {st?.state === "ok" && st.m3u && (
                          <div className="mt-2 space-y-2">
                            <div className="flex items-center gap-2">
                              <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{st.m3u}</code>
                              <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(st.m3u!); toast.success("Lista copiada"); }}><Copy className="h-4 w-4" /> Copiar</Button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {devicesOf(c.username).map((cl) => (
                                <Button key={cl.id} size="sm" disabled={sending === cl.id} onClick={() => sendTo(cl, st.m3u!, st.server ?? "")}>
                                  {sending === cl.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar para {findApp(cl.appId)?.name ?? cl.appId} ({cl.mac})
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      {st?.state === "run" && <Loader2 className="h-4 w-4 animate-spin" />}
                      {st?.state === "ok" && <CheckCircle2 className="h-4 w-4 text-success" />}
                      {st?.state === "err" && <XCircle className="h-4 w-4 text-destructive" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

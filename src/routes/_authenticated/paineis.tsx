import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Cable, Server, LockKeyhole, Loader2, Search, Unplug, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { PANEL_CATALOG } from "@/lib/panels";
import { connectPanel, disconnectPanel, getPanelConnection, getPanelCustomers } from "@/lib/panels.functions";
import { getAdminAccess } from "@/lib/admin.functions";

const connectionOptions = (userId: string) => queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() });
export const Route = createFileRoute("/_authenticated/paineis")({
  head: () => ({ meta: [
    { title: "Painéis conectados — UpLIST" }, { name: "description", content: "Conexões individuais com painéis de servidores no UpLIST." },
    { property: "og:title", content: "Painéis conectados — UpLIST" }, { property: "og:description", content: "Gerencie suas conexões de painéis de servidores." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context }) => {
    const access = await getAdminAccess();
    if (access.master || access.permissions.some((p) => p.area === "paineis" && p.enabled)) await context.queryClient.ensureQueryData(connectionOptions(context.user.id));
  },
  component: PanelsPage,
});
function PanelsPage() {
  const { master, permissions } = useAdministrativeAccess();
  if (!master && !permissions.some((p) => p.area === "paineis" && p.enabled)) return null;
  return <Panels />;
}
function Panels() {
  const { user } = Route.useRouteContext();
  const connection = useSuspenseQuery(connectionOptions(user.id));
  const login = useServerFn(connectPanel), disconnect = useServerFn(disconnectPanel), read = useServerFn(getPanelCustomers);
  const [selected, setSelected] = useState("progestor"), [username, setUsername] = useState(""), [password, setPassword] = useState(""), [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [directory, setDirectory] = useState<Awaited<ReturnType<typeof getPanelCustomers>> | null>(null);
  const run = async (action: () => Promise<void>) => { setBusy(true); setError(""); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir."); } finally { setBusy(false); } };
  const load = (page: number) => run(async () => { setDirectory(await read({ data: { page, search } })); });
  return <div className="mx-auto max-w-5xl space-y-8">
    <header className="flex items-center gap-4 border-b pb-6"><Cable className="h-8 w-8 text-primary" /><div><h1 className="text-2xl font-black">Painéis</h1><p className="text-sm text-muted-foreground">Conexões de servidores</p></div></header>
    <div className="grid gap-3 sm:grid-cols-3">{PANEL_CATALOG.map((panel) => <Button key={panel.id} variant={selected === panel.id ? "secondary" : "outline"} disabled={busy} onClick={() => { setSelected(panel.id); setError(""); }} className="h-auto min-h-28 justify-start gap-3 whitespace-normal p-4 text-left"><Server className="h-6 w-6 shrink-0 text-primary" /><span className="min-w-0"><span className="block text-base font-bold">{panel.name}</span><span className="block text-xs text-muted-foreground">{panel.provider}</span><span className={`mt-2 block text-xs ${panel.available ? "text-success" : "text-muted-foreground"}`}>{panel.available ? (connection.data ? "Conectado" : "Disponível") : "Em preparação"}</span></span></Button>)}</div>
    {selected !== "progestor" ? <div className="flex items-center gap-3 border-y py-8 text-muted-foreground"><LockKeyhole className="h-5 w-5" /><p>Conexão ainda não disponível.</p></div> : <>
      <section className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">ProGestor</h2><p className="text-sm text-muted-foreground">progestor.net</p></div>{connection.data && <Button variant="outline" disabled={busy} onClick={() => run(async () => { await disconnect(); setDirectory(null); await connection.refetch(); })}><Unplug className="h-4 w-4" />Desconectar</Button>}</div>
        {!connection.data ? <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await login({ data: { panelId: "progestor", username, password } }); setPassword(""); await connection.refetch(); }); }} className="grid max-w-xl gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="panel-user">Usuário do painel</Label><Input id="panel-user" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} /></div><div className="space-y-2"><Label htmlFor="panel-password">Senha do painel</Label><Input id="panel-password" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} /></div><Button type="submit" disabled={busy || !username.trim() || !password} className="sm:col-span-2 sm:justify-self-start">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cable className="h-4 w-4" />}Conectar conta</Button></form> : <>
          <div className="flex items-center gap-2 text-sm text-success"><span className="h-2 w-2 rounded-full bg-success" />Conta conectada · {new Date(connection.data.connected_at).toLocaleDateString("pt-BR")}</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(1); }}><Input aria-label="Buscar no ProGestor" placeholder="Buscar usuário" value={search} onChange={(e) => setSearch(e.target.value)} /><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Buscar</Button></form>
          {directory && <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-muted-foreground">{directory.total} clientes</span><div className="flex items-center gap-3"><Button size="icon" variant="outline" aria-label="Página anterior" disabled={busy || directory.page <= 1} onClick={() => load(directory.page - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="text-sm">{directory.page} / {directory.pages}</span><Button size="icon" variant="outline" aria-label="Próxima página" disabled={busy || directory.page >= directory.pages} onClick={() => load(directory.page + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground"><tr><th className="p-3">Usuário</th><th className="p-3">Vencimento</th><th className="p-3">Telas</th><th className="p-3">Status</th></tr></thead><tbody>{directory.customers.map((customer) => <tr key={customer.id} className="border-b"><td className="p-3">{customer.username}</td><td className="p-3">{customer.expires || "—"}</td><td className="p-3">{customer.screens || "—"}</td><td className="p-3">{customer.status || "—"}</td></tr>)}</tbody></table>{!directory.customers.length && <p className="py-8 text-center text-muted-foreground">Nenhum cliente encontrado.</p>}</div></div>}
        </>}
      </section>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </>}
  </div>;
}
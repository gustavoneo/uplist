import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, FileCheck2, History, Search, Store } from "lucide-react";
import { filterActivationHistory, type ActivationHistoryEntry } from "@/lib/activation-history";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActivationReceipt } from "./ActivationReceipt";
import { ActivationHistoryRemoval } from "./ActivationHistoryRemoval";

export function ActivationHistoryPage({ entries, onRemove }: { entries: ActivationHistoryEntry[]; onRemove?: (ids: string[]) => Promise<void> }) {
  const [search, setSearch] = useState("");
  const [app, setApp] = useState("all");
  const [expiry, setExpiry] = useState("all");
  const [ascending, setAscending] = useState(false);
  const [receipt, setReceipt] = useState<ActivationHistoryEntry | null>(null);
  const [now] = useState(() => Date.now());
  const rows = filterActivationHistory(entries, search, app === "all" ? "" : app, expiry, ascending, now);
  const apps = [...new Set(entries.map((entry) => entry.appName))].sort();
  const counts = apps.map((name) => ({ name, count: entries.filter((entry) => entry.appName === name).length })).sort((a, b) => b.count - a.count);
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-extrabold"><History className="h-6 w-6 text-primary" />Histórico de ativações</h1><p className="mt-1 text-sm text-muted-foreground">Ativações da sua conta</p></div><Button asChild variant="outline"><Link to="/loja-apps"><Store className="h-4 w-4" />Apps</Link></Button></header>
    <section aria-label="Filtros" className="grid gap-3 border-y border-border py-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]">
      <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar ativação" placeholder="Cliente, telefone, MAC ou app" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div>
      <Select value={app} onValueChange={setApp}><SelectTrigger aria-label="Aplicativo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os apps</SelectItem>{apps.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select>
      <Select value={expiry} onValueChange={setExpiry}><SelectTrigger aria-label="Vencimento"><SelectValue /></SelectTrigger><SelectContent>{[{ value: "all", label: "Vencimento: qualquer" }, { value: "active", label: "Licença vigente" }, { value: "expired", label: "Licença vencida" }, { value: "lifetime", label: "Vitalício" }, { value: "unknown", label: "Sem vencimento informado" }].map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
      <Button variant="outline" onClick={() => setAscending(!ascending)}>{ascending ? <ArrowUpWideNarrow className="h-4 w-4" /> : <ArrowDownWideNarrow className="h-4 w-4" />}{ascending ? "Mais antigas" : "Mais recentes"}</Button>
    </section>
    <section aria-label="Apps mais ativados" className="space-y-4"><h2 className="font-bold">Apps mais ativados</h2><div className="grid grid-cols-2 gap-4 border-b border-border pb-4"><div><p className="text-xs text-muted-foreground">Ativações confirmadas</p><p className="text-2xl font-extrabold">{entries.filter((e) => !e.status || e.status === "activated").length}</p></div><div><p className="text-xs text-muted-foreground">Apps distintos</p><p className="text-2xl font-extrabold">{apps.length}</p></div></div>{counts.slice(0, 7).map((item) => <div key={item.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem] items-center gap-3 text-xs"><span className="break-words">{item.name}</span><meter aria-label={item.name} min={0} max={counts[0]?.count || 1} value={item.count} className="h-5 w-full accent-primary" /><span className="text-right font-bold">{item.count}</span></div>)}</section>
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{rows.length} resultado(s)</p>{onRemove && <ActivationHistoryRemoval all ids={entries.map((entry) => entry.id)} onRemove={onRemove} />}</div>
    <div className="space-y-3">{rows.map((entry) => <article key={entry.id} className="min-w-0 rounded-lg border border-border bg-card p-4"><div className="flex flex-wrap justify-between gap-2 border-b border-border pb-3">{onRemove && <ActivationHistoryRemoval ids={[entry.id]} onRemove={onRemove} />}<div><h2 className="break-words font-bold">{entry.appName}</h2><p className="text-xs text-muted-foreground">{new Date(entry.activatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p></div>{entry.status && entry.status !== "activated" ? <span className="text-xs font-bold text-warning">{entry.status === "awaiting_payment" ? "Aguardando pagamento" : "Aguardando ativação"}</span> : <span className="text-xs font-bold text-success">Ativado</span>}</div><dl className="mt-4 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">MAC</dt><dd className="break-all font-mono text-sm font-bold">{entry.mac}</dd></div><div><dt className="text-xs text-muted-foreground">Valor</dt><dd className="font-bold text-primary">{entry.salePrice.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd></div><div><dt className="text-xs text-muted-foreground">Cliente</dt><dd className="break-words text-sm">{entry.customerName || "Não informado"}</dd><dd className="text-xs text-muted-foreground">{entry.customerPhone || ""}</dd></div><div><dt className="text-xs text-muted-foreground">Vencimento</dt><dd className="text-sm">{entry.expiresAt === null ? "Vitalício" : entry.expiresAt ? new Date(entry.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Não informado"}</dd></div></dl>{(!entry.status || entry.status === "activated") && <Button variant="outline" className="mt-4 w-full" onClick={() => setReceipt(entry)}><FileCheck2 className="h-4 w-4" />Comprovante de ativação</Button>}</article>)}</div>
    {!rows.length && <div className="py-10 text-center text-muted-foreground"><History className="mx-auto mb-3 h-8 w-8" /><p>{entries.length ? "Nenhuma ativação encontrada." : "Nenhuma ativação realizada."}</p></div>}
    {receipt && <ActivationReceipt entry={receipt} onClose={() => setReceipt(null)} />}
  </div>;
}
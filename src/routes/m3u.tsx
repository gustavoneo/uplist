import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Check, Copy, Film, Loader2, Radar, RotateCw, Search, Server, Trash2, Tv, Clapperboard, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocalStore } from "@/hooks/use-local-store";
import { daysUntil, parseM3uUrl, relativeTime } from "@/lib/iptv";
import { testM3u } from "@/server/iptv.functions";

export const Route = createFileRoute("/m3u")({
  head: () => ({
    meta: [
      { title: "Testador M3U / Xtream — IPTV ToolPRO" },
      { name: "description", content: "Diagnóstico completo de linhas M3U e Xtream Codes: status, validade, canais, filmes e séries." },
      { property: "og:title", content: "Testador M3U / Xtream — IPTV ToolPRO" },
      { property: "og:description", content: "Teste qualquer linha IPTV em segundos." },
    ],
  }),
  component: M3uPage,
});

type Result = Extract<Awaited<ReturnType<typeof testM3u>>, { ok: true }>;
interface HistoryItem { id: string; label?: string | undefined; host: string; username: string; password: string; live: number; vod: number; series: number; at: number }

const STEPS = ["Conectando ao servidor...", "Autenticando credenciais...", "Carregando categorias...", "Mapeando canais, filmes e séries..."];

function M3uPage() {
  const [link, setLink] = useState("");
  const [host, setHost] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [label, setLabel] = useState("");
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useLocalStore<HistoryItem[]>("toolpro.history", []);

  function onLink(v: string) {
    setLink(v);
    const p = parseM3uUrl(v);
    if (p) { setHost(p.host); setUsername(p.username); setPassword(p.password); }
  }

  useEffect(() => {
    if (!running) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, 3)), 1200);
    return () => clearInterval(t);
  }, [running]);

  async function run(h = host, u = username, p = password, l = label) {
    if (!h || !u || !p) return void toast.error("Preencha host, usuário e senha", { description: "Ou cole o link M3U completo." });
    setRunning(true);
    setResult(null);
    try {
      const r = await testM3u({ data: { host: h, username: u, password: p } });
      if (!r.ok) {
        toast.error(r.error, { description: "Confira os dados da linha ou tente novamente em alguns minutos." });
        return;
      }
      setResult(r);
      toast.success("Linha testada com sucesso");
      setHistory((all) => [{ id: crypto.randomUUID(), label: l || undefined, host: h, username: u, password: p, live: r.live.items.length, vod: r.vod.items.length, series: r.series.items.length, at: Date.now() },
        ...all.filter((x) => !(x.host === h && x.username === u))].slice(0, 50));
    } catch (e) {
      toast.error("Falha ao testar", { description: (e as Error).message });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Testes de M3U</h1>
        <p className="mt-1 text-sm text-muted-foreground">Cole o link M3U ou informe os dados Xtream Codes para um diagnóstico completo.</p>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-3 md:p-6">
        <div className="space-y-2 md:col-span-3">
          <Label htmlFor="link">Link M3U completo</Label>
          <Input id="link" className="font-mono" placeholder="http://servidor.com:8080/get.php?username=...&password=...&type=m3u" value={link} onChange={(e) => onLink(e.target.value)} />
        </div>
        <Input aria-label="Host" placeholder="DNS / Host (http://servidor:8080)" value={host} onChange={(e) => setHost(e.target.value)} className="font-mono" />
        <Input aria-label="Usuário" placeholder="Usuário" value={username} onChange={(e) => setUsername(e.target.value)} />
        <Input aria-label="Senha" placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Input aria-label="Rótulo" placeholder="Rótulo (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} className="md:col-span-2" />
        <Button type="submit" disabled={running}>{running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />} Testar linha</Button>
      </form>

      <AnimatePresence>
        {running && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden rounded-2xl border bg-card p-5">
            <Progress value={(step + 1) * 25} className="mb-4" />
            <ol className="grid gap-2 sm:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s} className={`flex items-center gap-2 text-sm ${i <= step ? "text-foreground" : "text-muted-foreground"}`}>
                  {i < step ? <Check className="h-4 w-4 text-success" /> : i === step ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <span className="h-4 w-4 rounded-full border" />}
                  {s}
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>

      {result && <ResultView r={result} />}

      <section>
        <h2 className="mb-3 text-lg font-bold">Histórico <span className="text-muted-foreground">({history.length})</span></h2>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum teste realizado ainda.</p>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {history.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{h.label || h.host}</div>
                  <div className="truncate font-mono text-xs text-muted-foreground">{h.username} · {h.host}</div>
                </div>
                <div className="flex gap-3 text-xs text-muted-foreground"><span>{h.live} canais</span><span>{h.vod} filmes</span><span>{h.series} séries</span><span>{relativeTime(h.at)}</span></div>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" disabled={running} onClick={() => { setHost(h.host); setUsername(h.username); setPassword(h.password); setLabel(h.label ?? ""); run(h.host, h.username, h.password, h.label); }}><RotateCw className="h-3.5 w-3.5" /> Re-testar</Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(`${h.host}/get.php?username=${h.username}&password=${h.password}&type=m3u_plus`); toast.success("Linha copiada"); }}><Copy className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir" onClick={() => setHistory((all) => all.filter((x) => x.id !== h.id))}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ResultView({ r }: { r: Result }) {
  const days = daysUntil(r.account.expDate);
  const st = r.account.status.toLowerCase();
  const badge = st === "active" ? "bg-success/15 text-success" : st === "expired" ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground";
  const metrics = [
    { label: "Canais ao vivo", value: r.live.items.length, icon: Tv },
    { label: "Filmes (VOD)", value: r.vod.items.length, icon: Film },
    { label: "Séries", value: r.series.items.length, icon: Clapperboard },
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <div className="mb-3 flex items-center gap-2 font-bold"><User className="h-4 w-4" /> Conta <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge}`}>{r.account.status}{r.account.isTrial ? " · Teste" : ""}</span></div>
          <Row k="Expira em" v={r.account.expDate ? `${new Date(r.account.expDate * 1000).toLocaleDateString("pt-BR")}${days !== null ? ` (${days} dias)` : ""}` : "Ilimitado"} />
          <Row k="Telas" v={`${r.account.activeCons} / ${r.account.maxConnections}`} />
          <Row k="Formatos" v={r.account.formats.join(", ") || "—"} />
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <div className="mb-3 flex items-center gap-2 font-bold"><Server className="h-4 w-4" /> Servidor</div>
          <Row k="Host" v={r.server.host} />
          <Row k="Porta" v={r.server.port + (r.server.httpsPort ? ` · HTTPS ${r.server.httpsPort}` : "")} />
          <Row k="Protocolo" v={r.server.protocol} />
          <Row k="Timezone" v={r.server.timezone} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {metrics.map((m, i) => (
          <motion.div key={m.label} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.08 }} className="rounded-2xl border bg-card p-5">
            <m.icon className="h-5 w-5 text-primary" />
            <div className="mt-2 text-3xl font-extrabold tabular-nums">{m.value.toLocaleString("pt-BR")}</div>
            <div className="text-sm text-muted-foreground">{m.label}</div>
          </motion.div>
        ))}
      </div>
      <Explorer r={r} />
    </motion.div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-t py-2 text-sm first-of-type:border-t-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-mono">{v}</span></div>;
}

function Explorer({ r }: { r: Result }) {
  const [tab, setTab] = useState<"live" | "vod" | "series">("live");
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q.toLowerCase()), 250); return () => clearTimeout(t); }, [q]);
  const data = r[tab];
  const items = useMemo(() => data.items.filter((i) => (!cat || i.category === cat) && (!dq || i.name.toLowerCase().includes(dq))).slice(0, 300), [data, cat, dq]);
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setCat(null); }}>
          <TabsList><TabsTrigger value="live">Ao Vivo</TabsTrigger><TabsTrigger value="vod">Filmes</TabsTrigger><TabsTrigger value="series">Séries</TabsTrigger></TabsList>
        </Tabs>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr]">
        <div className="max-h-96 space-y-1 overflow-auto pr-1">
          <CatBtn active={!cat} onClick={() => setCat(null)} name="Todas" count={data.items.length} />
          {data.categories.map((c) => <CatBtn key={c.id} active={cat === c.name} onClick={() => setCat(c.name)} name={c.name} count={c.count} />)}
        </div>
        <div className="max-h-96 overflow-auto rounded-lg border">
          {items.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nada encontrado.</p> : items.map((i) => (
            <div key={`${i.id}-${i.name}`} className="flex items-center gap-3 border-b px-3 py-2 text-sm last:border-b-0">
              <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">#{i.id}</span>
              <span className="flex-1 truncate">{i.name}</span>
              <span className="hidden truncate text-xs text-muted-foreground sm:block sm:max-w-[40%]">{i.category}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CatBtn({ active, onClick, name, count }: { active: boolean; onClick: () => void; name: string; count: number }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted"}`}>
      <span className="truncate">{name}</span><span className="font-mono text-xs">{count}</span>
    </button>
  );
}

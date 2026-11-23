import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { BarChart3, Check, Clapperboard, Copy, Film, Gauge, Globe, History, KeyRound, Layers, Link2, Loader2, MonitorSmartphone, Radar, RotateCw, Search, Server, Tag, Trash2, Tv, User, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCloudStore as useLocalStore } from "@/hooks/use-cloud-store";
import { daysUntil, parseM3uUrl, relativeTime } from "@/lib/iptv";
import { loadM3uContent, testM3u } from "@/lib/iptv.functions";
import { loadM3uContentInBrowser, testM3uInBrowser, type XtreamKind } from "@/lib/xtream-test";

export const Route = createFileRoute("/_authenticated/m3u")({
  head: () => ({
    meta: [
      { title: "Testador M3U / Xtream — UpLIST" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Diagnóstico completo de linhas M3U e Xtream Codes: status, validade, canais, filmes e séries." },
      { property: "og:title", content: "Testador M3U / Xtream — UpLIST" },
      { property: "og:description", content: "Teste qualquer linha IPTV em segundos." },
    ],
  }),
  component: M3uPage,
});

type Result = Extract<Awaited<ReturnType<typeof testM3u>>, { ok: true }>;
type Section = Result["live"];
type ContentState = Partial<Record<XtreamKind, Section | "loading" | "error">>;
const KINDS: XtreamKind[] = ["live", "vod", "series"];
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
  const [elapsed, setElapsed] = useState(0);
  const [content, setContent] = useState<ContentState>({});
  const contentRun = useRef(0);

  /** Starts only after a successful test, one section at a time, so it never slows the test itself. */
  async function loadContent(creds: { host: string; username: string; password: string }) {
    const id = ++contentRun.current;
    setContent({ live: "loading", vod: "loading", series: "loading" });
    for (const kind of KINDS) {
      let r: Awaited<ReturnType<typeof loadM3uContent>>;
      try {
        r = await loadM3uContent({ data: { ...creds, kind } });
        if (!r.ok && r.browserFallback) r = await loadM3uContentInBrowser(creds, kind);
      } catch { r = { ok: false as const, browserFallback: false, error: "" }; }
      if (contentRun.current !== id) return;
      setContent((c) => ({ ...c, [kind]: r.ok ? r.data : "error" }));
    }
  }
  const [history, setHistory] = useLocalStore<HistoryItem[]>("toolpro.history", []);
  const resultRef = useRef<HTMLDivElement>(null);
  const runLock = useRef(false);

  // Desce a tela até o resultado assim que o teste termina e destaca o bloco.
  // Espera o painel de progresso terminar de recolher para a rolagem parar no ponto certo.
  useEffect(() => {
    if (!result) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => {
      const target = resultRef.current;
      if (!target) return;
      target.scrollIntoView?.({ behavior: reduced ? "instant" : "smooth", block: "start", inline: "nearest" });
      if (!reduced) target.animate?.([{ opacity: 0.4, transform: "scale(0.985)" }, { opacity: 1, transform: "scale(1)" }], { duration: 450, easing: "ease-out" });
    }, reduced ? 0 : 350);
    return () => clearTimeout(timer);
  }, [result]);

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
    if (runLock.current) return;
    runLock.current = true;
    setRunning(true);
    setResult(null);
    contentRun.current++;
    setContent({});
    try {
      const t0 = performance.now();
      let r = await testM3u({ data: { host: h, username: u, password: p } });
      if (!r.ok && "browserFallback" in r && r.browserFallback) {
        r = await testM3uInBrowser({ host: h, username: u, password: p });
      }
      if (!r.ok) {
        toast.error(r.error, { description: "Confira os dados da linha ou tente novamente em alguns minutos." });
        return;
      }
      setElapsed(performance.now() - t0);
      setResult(r);
      void loadContent({ host: h, username: u, password: p });
      toast.success("Linha testada com sucesso", r.partial ? { description: "Parte do catálogo não respondeu; os dados da conta estão corretos." } : undefined);
      setHistory((all) => [{ id: crypto.randomUUID(), label: l || undefined, host: h, username: u, password: p, live: r.live.total, vod: r.vod.total, series: r.series.total, at: Date.now() },
        ...all.filter((x) => !(x.host === h && x.username === u))].slice(0, 10));
    } catch (e) {
      toast.error("Falha ao testar", { description: (e as Error).message });
    } finally {
      runLock.current = false;
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-hero p-6 text-primary-foreground shadow-glow md:p-8">
        <div className="pointer-events-none absolute inset-0 hero-grid" />
        
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/40 to-transparent" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/20 px-3 py-1 text-xs font-bold uppercase tracking-widest backdrop-blur"><Radar className="h-3.5 w-3.5" /> Diagnóstico</div>
            <h1 className="mt-3 text-3xl font-black tracking-tight md:text-4xl">Testes de M3U</h1>
            <p className="mt-2 max-w-xl text-sm text-primary-foreground/75">Cole o link M3U ou os dados Xtream Codes e veja status, validade, telas, velocidade de resposta e todo o conteúdo da linha.</p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[["Testes", history.length], ["Canais", history[0]?.live ?? 0], ["Filmes", history[0]?.vod ?? 0]].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-primary-foreground/15 bg-primary-foreground/5 px-5 py-3 backdrop-blur-md ring-1 ring-inset ring-primary/30">
                <div className="text-xl font-black tabular-nums">{Number(v).toLocaleString("pt-BR")}</div>
                <div className="text-[11px] uppercase tracking-wider text-primary-foreground/85">{k}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="panel space-y-4 p-5 md:p-6">
        <div className="space-y-2">
          <Label htmlFor="link" className="flex items-center gap-2 text-sm font-bold"><Link2 className="h-4 w-4 text-primary" /> Link M3U completo</Label>
          <Input id="link" className="h-12 rounded-xl bg-field font-mono text-sm" placeholder="http://servidor.com:8080/get.php?username=...&password=...&type=m3u" value={link} onChange={(e) => onLink(e.target.value)} />
          <p className="text-xs text-muted-foreground">Os campos abaixo são preenchidos automaticamente ao colar o link.</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground"><span className="h-px flex-1 bg-border" />ou Xtream Codes<span className="h-px flex-1 bg-border" /></div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field icon={Globe} label="DNS / Host"><Input aria-label="Host" placeholder="http://servidor:8080" value={host} onChange={(e) => setHost(e.target.value)} className="h-11 rounded-xl bg-field pl-10 font-mono" /></Field>
          <Field icon={User} label="Usuário"><Input aria-label="Usuário" placeholder="usuário" value={username} onChange={(e) => setUsername(e.target.value)} className="h-11 rounded-xl bg-field pl-10" /></Field>
          <Field icon={KeyRound} label="Senha"><Input aria-label="Senha" placeholder="senha" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 rounded-xl bg-field pl-10" /></Field>
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="flex-1"><Field icon={Tag} label="Rótulo (opcional)"><Input aria-label="Rótulo" placeholder="Ex.: Cliente João" value={label} onChange={(e) => setLabel(e.target.value)} className="h-11 rounded-xl bg-field pl-10" /></Field></div>
          <Button type="submit" disabled={running} className="h-11 rounded-xl bg-cta px-8 font-bold shadow-glow hover:opacity-95">{running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />} Testar linha</Button>
        </div>
      </form>

      <AnimatePresence>
        {running && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="panel overflow-hidden p-5">
            <Progress value={(step + 1) * 25} className="mb-4 h-2" />
            <ol className="grid gap-3 sm:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s} className={`flex items-center gap-2 rounded-xl p-2 text-sm font-semibold transition-colors ${i === step ? "bg-field text-foreground" : i < step ? "text-foreground" : "text-muted-foreground"}`}>
                  {i < step ? <Check className="h-4 w-4 text-success" /> : i === step ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <span className="h-4 w-4 rounded-full border-2" />}
                  {s}
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>

      {result && <div ref={resultRef} className="scroll-mt-24"><ResultView r={result} ms={elapsed} content={content} /></div>}

      <section className="panel p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-black">Histórico</h2>
          <span className="rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-primary">{history.length}</span>
          {history.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="ml-auto rounded-lg text-destructive"><Trash2 className="h-3.5 w-3.5" /> Limpar histórico</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Limpar histórico de testes?</AlertDialogTitle><AlertDialogDescription>Todos os testes salvos no seu histórico serão removidos. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { setHistory([]); toast.success("Histórico limpo"); }}>Limpar histórico</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        {history.length === 0 ? (
          <div className="grid place-items-center gap-2 rounded-2xl border-2 border-dashed p-10 text-center text-sm text-muted-foreground"><Radar className="h-8 w-8 opacity-40" />Nenhum teste realizado ainda.</div>
        ) : (
          <div className="grid gap-2">
            {history.slice(0, 10).map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3 text-sm transition-shadow hover:shadow-md">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-primary-foreground"><Tv className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{h.label || h.host}</div>
                  <div className="truncate font-mono text-xs text-muted-foreground">{h.username} · {h.host}</div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                  <Chip>{h.live.toLocaleString("pt-BR")} canais</Chip><Chip>{h.vod.toLocaleString("pt-BR")} filmes</Chip><Chip>{h.series.toLocaleString("pt-BR")} séries</Chip>
                  <span className="self-center px-1 text-muted-foreground">{relativeTime(h.at)}</span>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" className="rounded-lg" disabled={running} onClick={() => { setHost(h.host); setUsername(h.username); setPassword(h.password); setLabel(h.label ?? ""); run(h.host, h.username, h.password, h.label); }}><RotateCw className="h-3.5 w-3.5" /> Re-testar</Button>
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

function Field({ icon: Icon, label, children }: { icon: typeof User; label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      <span className="relative block"><Icon className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />{children}</span>
    </label>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-field px-2.5 py-1 text-foreground/80">{children}</span>;
}

function ResultView({ r, ms, content }: { r: Result; ms: number; content: ContentState }) {
  const days = daysUntil(r.account.expDate);
  const st = r.account.status.toLowerCase();
  const active = st === "active";
  const tone = active ? "bg-success text-success-foreground" : st === "expired" ? "bg-destructive text-destructive-foreground" : "bg-muted text-muted-foreground";
  const label = active ? "Ativa" : st === "expired" ? "Expirada" : r.account.status;
  const total = r.live.total + r.vod.total + r.series.total;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const metrics = [
    { label: "Canais ao vivo", value: r.live.total, cats: r.live.categories.length, icon: Tv },
    { label: "Filmes (VOD)", value: r.vod.total, cats: r.vod.categories.length, icon: Film },
    { label: "Séries", value: r.series.total, cats: r.series.categories.length, icon: Clapperboard },
  ];
  const speed = ms < 1500 ? { t: "Excelente", c: "text-success" } : ms < 4000 ? { t: "Boa", c: "text-warning" } : { t: "Lenta", c: "text-destructive" };
  const screens = r.account.maxConnections || 1;
  const lifePct = days === null ? 100 : Math.max(0, Math.min(100, (days / 30) * 100));
  const top = [...r.live.categories].sort((a, b) => b.count - a.count).slice(0, 6);
  const topMax = top[0]?.count || 1;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="panel flex flex-wrap items-center gap-5 p-5 md:p-6">
        <div className="relative grid h-24 w-24 shrink-0 place-items-center">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-border" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.5" fill="none" className={active ? "stroke-success" : "stroke-destructive"} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${lifePct * 0.974} 100`} />
          </svg>
          <div className="text-center"><div className="text-2xl font-black leading-none tabular-nums">{days ?? "∞"}</div><div className="text-[10px] font-bold uppercase text-muted-foreground">dias</div></div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider ${tone}`}>{label}</span>
            {r.account.isTrial && <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">Teste</span>}
          </div>
          <div className="mt-2 truncate text-xl font-black">{r.server.host}</div>
          <div className="text-sm text-muted-foreground">Expira em {r.account.expDate ? new Date(r.account.expDate * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "nunca (ilimitado)"}</div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Stat icon={Gauge} k="Resposta" v={`${(ms / 1000).toFixed(1)}s`} sub={speed.t} subClass={speed.c} />
          <Stat icon={MonitorSmartphone} k="Telas" v={`${r.account.activeCons}/${r.account.maxConnections}`} sub={r.account.activeCons >= screens ? "Todas em uso" : "Disponível"} />
          <Stat icon={Layers} k="Conteúdo" v={total.toLocaleString("pt-BR")} sub="itens" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {metrics.map((m, i) => (
          <motion.div key={m.label} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.08 }} className="panel p-5">
            <div className="flex items-center justify-between">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-primary-foreground shadow-glow"><m.icon className="h-5 w-5" /></div>
              <span className="text-xs font-bold text-muted-foreground">{pct(m.value)}%</span>
            </div>
            <div className="mt-4 text-3xl font-black tabular-nums">{m.value.toLocaleString("pt-BR")}</div>
            <div className="text-sm font-semibold text-muted-foreground">{m.label} · {m.cats} categorias</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-field"><div className="h-full rounded-full bg-brand" style={{ width: `${pct(m.value)}%` }} /></div>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="panel p-5">
          <div className="mb-3 flex items-center gap-2 font-black"><Server className="h-4 w-4 text-primary" /> Servidor</div>
          <Row k="Host" v={r.server.host} />
          <Row k="Porta" v={r.server.port + (r.server.httpsPort ? ` · HTTPS ${r.server.httpsPort}` : "")} />
          <Row k="Protocolo" v={r.server.protocol.toUpperCase()} />
          <Row k="Fuso horário" v={r.server.timezone} />
          <Row k="Formatos" v={r.account.formats.join(", ") || "—"} />
        </div>
        <div className="panel p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2 font-black"><BarChart3 className="h-4 w-4 text-primary" /> Maiores categorias ao vivo</div>
          {top.length === 0 ? <p className="text-sm text-muted-foreground">Sem categorias de canais.</p> : (
            <div className="space-y-2.5">
              {top.map((c) => (
                <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
                  <span className="truncate font-semibold">{c.name}</span><span className="font-mono text-xs text-muted-foreground">{c.count}</span>
                  <div className="col-span-2 h-2 overflow-hidden rounded-full bg-field"><motion.div initial={{ width: 0 }} animate={{ width: `${(c.count / topMax) * 100}%` }} className="h-full rounded-full bg-brand" /></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <Explorer r={r} content={content} />
    </motion.div>
  );
}

function Stat({ icon: Icon, k, v, sub, subClass = "text-muted-foreground" }: { icon: typeof User; k: string; v: string; sub: string; subClass?: string }) {
  return (
    <div className="min-w-[96px] rounded-2xl border bg-card px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" />{k}</div>
      <div className="mt-1 text-lg font-black tabular-nums">{v}</div>
      <div className={`text-[11px] font-bold ${subClass}`}>{sub}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-t py-2 text-sm first-of-type:border-t-0"><span className="text-muted-foreground">{k}</span><span className="truncate font-mono">{v}</span></div>;
}

function Explorer({ r, content }: { r: Result; content: ContentState }) {
  const [tab, setTab] = useState<"live" | "vod" | "series">("live");
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(q.toLowerCase()), 250); return () => clearTimeout(t); }, [q]);
  const loaded = content[tab];
  const full = typeof loaded === "object" ? loaded : null;
  const data = full ?? r[tab];
  const items = useMemo(() => data.items.filter((i) => (!cat || i.category === cat) && (!dq || i.name.toLowerCase().includes(dq))).slice(0, 300), [data, cat, dq]);
  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setCat(null); }}>
          <TabsList><TabsTrigger value="live">Ao Vivo</TabsTrigger><TabsTrigger value="vod">Filmes</TabsTrigger><TabsTrigger value="series">Séries</TabsTrigger></TabsList>
        </Tabs>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="rounded-xl bg-field pl-9" placeholder="Buscar..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr]">
        <div className="max-h-96 space-y-1 overflow-auto pr-1">
          <CatBtn active={!cat} onClick={() => setCat(null)} name="Todas" count={data.total} />
          {data.categories.map((c) => <CatBtn key={c.id} active={cat === c.name} onClick={() => setCat(c.name)} name={c.name} count={c.count} />)}
        </div>
        <div className="max-h-96 overflow-auto rounded-xl border bg-card">
          {loaded === "loading" && <p className="flex items-center gap-2 border-b px-3 py-2 text-xs font-semibold text-primary"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Lista aprovada. Carregando todo o conteúdo para busca...</p>}
          {loaded === "error" && <p className="border-b px-3 py-2 text-xs text-destructive">Não foi possível carregar todo o conteúdo desta aba. O teste da lista continua válido.</p>}
          {full && data.total > data.items.length && <p className="border-b px-3 py-2 text-xs text-muted-foreground">Catálogo grande: mostrando os primeiros {data.items.length.toLocaleString("pt-BR")} de {data.total.toLocaleString("pt-BR")} itens na busca.</p>}
          {items.length === 0 && loaded === "loading" ? null : items.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nada encontrado.</p> : items.map((i) => (
            <div key={`${i.id}-${i.name}`} className="flex items-center gap-3 border-b px-3 py-2 text-sm transition-colors last:border-b-0 hover:bg-field">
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
    <button onClick={onClick} className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${active ? "bg-brand font-bold text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
      <span className="truncate">{name}</span><span className="font-mono text-xs">{count}</span>
    </button>
  );
}

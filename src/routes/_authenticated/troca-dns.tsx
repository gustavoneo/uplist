import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, ChevronDown, ChevronsUpDown, CheckCircle2, Loader2, Repeat, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { AppLogo } from "@/components/AppLogo";
import { findApp } from "@/lib/app-catalog";
import { CLIENTS_KEY, type Client, type Playlist } from "@/lib/clients";
import { dnsOf, swapDns } from "@/lib/dns";
import { getDriver, isAddOnlyApp, isUploadOnlyApp, isUploadSession } from "@/lib/portal-drivers";
import { autoLogin, deviceCall } from "@/lib/device-session";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { OWN_DNS_KEY, type OwnDns } from "@/lib/own-dns";
import { usePlan, useLicenseToken, useCommercialAccount } from "@/hooks/use-trial";
import { bulkDnsLimit, bulkDnsLimitMsg } from "@/lib/license-plans";
import { payUrl } from "@/lib/license";
import { bulkSpacingMs, failedIds } from "@/lib/bulk-pacing";
import { CommercialSubscriptionButton } from "@/components/CommercialSubscriptionButton";
import { useRenewalsEnabled } from "@/components/RenewalsAvailability";
import { RenewalPaymentLink } from "@/components/RenewalPaymentLink";

export const Route = createFileRoute("/_authenticated/troca-dns")({
  head: () => ({
    meta: [
      { title: "Troca de DNS em massa — UpLIST" },
      { name: "description", content: "Troque o servidor das listas de vários aparelhos de uma vez." },
      { property: "og:title", content: "Troca de DNS em massa — UpLIST" },
      { property: "og:description", content: "Atualize o DNS das playlists de todos os clientes de uma só vez." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DnsPage,
});

type Status = { state: "wait" | "run" | "ok" | "fail" | "skip"; msg: string };

function DnsPage() {
  const renewalsEnabled = useRenewalsEnabled();
  const [clients, setClients] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [ownDns] = useCloudStore<OwnDns[]>(OWN_DNS_KEY, []);
  const plan = usePlan(); const licToken = useLicenseToken();
  const { commercial } = useCommercialAccount();
  const cap = bulkDnsLimit(plan);
  const capped = Number.isFinite(cap);
  const safetyOnly = !Number.isFinite(plan.macs);
  const warnCap = () => toast.warning(bulkDnsLimitMsg(plan), safetyOnly ? undefined : { description: renewalsEnabled ? "Consulte Minha Assinatura para ajustar seu plano." : "Renovações desativadas pelo administrador." });
  const [oldDns, setOldDns] = useState("");
  const [newDns, setNewDns] = useState("");
  const [q, setQ] = useState("");
  const [appFilter, setAppFilter] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const lk = (cid: string, pid: string) => `${cid}:${pid}`;
  const toggleList = (k: string) => setSkipped((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const flip = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const failed = failedIds(status);
  const valid = !!dnsOf(oldDns) && !!dnsOf(newDns) && dnsOf(oldDns) !== dnsOf(newDns);
  const devices = useMemo(() => {
    const t = q.trim().toLowerCase();
    return clients
      .filter((c) => !!getDriver(c.appId) && (!appFilter || c.appId === appFilter))
      .map((c) => ({ c, hits: valid ? c.playlists.filter((p) => swapDns(p.url, oldDns, newDns)).length : 0 }))
      .filter(({ c }) => !t || c.name.toLowerCase().includes(t) || (findApp(c.appId)?.name.toLowerCase().includes(t) ?? false) || c.mac.toLowerCase().includes(t))
      .sort((a, b) => b.hits - a.hits || a.c.name.localeCompare(b.c.name));
  }, [clients, q, oldDns, newDns, valid, appFilter]);
  const appIds = useMemo(() => [...new Set(clients.filter((c) => !!getDriver(c.appId)).map((c) => c.appId))], [clients]);
  const pickApp = (id: string) => { setAppFilter(id); setPicked(new Set()); setOpen(new Set()); };

  const pickMatches = () => { const all = devices.filter((d) => d.hits > 0).map((d) => d.c.id); const ids = capped ? all.slice(0, cap) : all; if (ids.length < all.length) warnCap(); setPicked(new Set(ids)); setOpen(new Set(ids)); };
  const toggle = (id: string) => {
    const on = !picked.has(id);
    if (on && capped && picked.size >= cap) { warnCap(); return; }
    setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    const hasHits = devices.some((d) => d.c.id === id && d.hits > 0);
    if (on && hasHits) setOpen((s) => new Set(s).add(id));
    if (!on) setOpen((s) => { const n = new Set(s); n.delete(id); return n; });
  };
  const allOpen = devices.length > 0 && devices.every((d) => open.has(d.c.id));
  const set = (id: string, s: Status) => setStatus((m) => ({ ...m, [id]: s }));

  const call = deviceCall;
  const login = (c: Client) => autoLogin(c);

  async function runOne(c: Client): Promise<Playlist[] | null> {
    set(c.id, { state: "run", msg: "Conectando..." });
    const token = await login(c);
    set(c.id, { state: "run", msg: "Trocando listas..." });
    let changed = 0;
    let warning = "";
    if (isUploadSession(token)) {
      for (const p of c.playlists) {
        if (skipped.has(lk(c.id, p.id))) continue;
        const url = swapDns(p.url, oldDns, newDns);
        if (!url) continue;
        const r = await call(c, { action: "save", token, playlist: { name: p.name, url, ...(p.pin ? { pin: p.pin } : {}) } });
        if (!r.ok) throw new Error(r.error);
        changed++;
      }
    } else {
      const l = await call(c, { action: "list", token });
      if (!l.ok) throw new Error(l.error);
      for (const p of l.playlists ?? []) {
        const local = c.playlists.find((x) => x.id === p.id) ?? c.playlists.find((x) => x.url.trim() === p.url.trim());
        if (local && skipped.has(lk(c.id, local.id))) continue;
        const url = swapDns(p.url, oldDns, newDns);
        if (!url) continue;
        const pin = c.playlists.find((x) => x.id === p.id)?.pin;
        if (isAddOnlyApp(c.appId)) {
          // No in-place edit: add the new list, confirm it, then remove only the old ID. Never repeat the add.
          const r = await call(c, { action: "save", token, playlist: { name: p.name, url, ...(pin ? { pin } : {}) } });
          if (!r.ok) throw new Error(r.error);
          changed++;
          const chk = await call(c, { action: "list", token });
          if (!chk.ok || !chk.playlists?.some((x) => x.url.trim() === url.trim())) { warning = "nova lista enviada, mas não confirmada; a antiga foi mantida"; continue; }
          const d = await call(c, { action: "delete", token, playlistId: p.id, ...(pin ? { pin } : {}) });
          if (!d.ok) warning = `nova lista enviada; a antiga não foi removida (${d.error})`;
          continue;
        }
        const r = await call(c, { action: "save", token, playlist: { id: p.id, name: p.name, url, ...(pin ? { pin } : {}) } });
        if (!r.ok) throw new Error(r.error);
        changed++;
      }
    }
    if (!changed) { set(c.id, { state: "skip", msg: "Nenhuma lista com o DNS antigo" }); return null; }
    set(c.id, { state: "ok", msg: isUploadSession(token) ? `${changed} lista(s) enviada(s); remova as antigas na TV` : `${changed} lista(s) trocada(s)${warning ? ` — ${warning}. Confira na TV.` : ""}` });
    return c.playlists.map((p) => { if (skipped.has(lk(c.id, p.id))) return p; const url = swapDns(p.url, oldDns, newDns); return url ? { ...p, url } : p; });
  }

  async function run(only?: Set<string>) {
    const chosen = only ?? picked;
    const all = clients.filter((c) => chosen.has(c.id) && (!appFilter || c.appId === appFilter));
    const list = capped ? all.slice(0, cap) : all;
    if (list.length < all.length) warnCap();
    if (!list.length || !valid) return;
    setRunning(true);
    setStatus(Object.fromEntries(list.map((c) => [c.id, { state: "wait", msg: "Na fila" } as Status])));
    let ok = 0, bad = 0;
    const pause = bulkSpacingMs(list.length);
    for (const [i, c] of list.entries()) {
      if (i > 0 && pause) await new Promise((r) => setTimeout(r, pause));
      try {
        const pl = await runOne(c);
        if (pl) { if (!await setClients((all) => all.map((x) => (x.id === c.id ? { ...x, playlists: pl } : x)))) throw new Error("DNS atualizado na TV, mas não salvo na conta."); ok++; }
      } catch (e) { bad++; set(c.id, { state: "fail", msg: (e as Error).message }); }
    }
    setRunning(false);
    toast[bad ? "warning" : "success"]("Troca de DNS concluída", { description: `${ok} aparelho(s) atualizados${bad ? `, ${bad} com erro` : ""}.` });
  }

  const sample = devices.find((d) => d.hits)?.c.playlists.find((p) => swapDns(p.url, oldDns, newDns));

  return (
    <div className="w-full space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Repeat className="h-6 w-6 text-primary" /> Troca de DNS em massa</h1>
        <p className="text-sm text-muted-foreground">Troca só o servidor das listas — usuário e senha de cada cliente continuam iguais.</p>
        {capped && (
          <p className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg border bg-muted px-3 py-1.5 text-xs">
            <span>Plano <b>{plan.label}</b>: troca de até <b>{cap} TVs</b> por vez · {picked.size}/{cap} selecionadas</span>
            {safetyOnly ? <span className="text-muted-foreground">Lotes seguros contra bloqueio nos portais</span> : commercial ? <CommercialSubscriptionButton compact /> : <RenewalPaymentLink className="font-semibold text-primary underline" href={payUrl(licToken)}>{plan.id === "trial" ? "Assinar" : "Fazer upgrade"}</RenewalPaymentLink>}
          </p>
        )}
      </div>

      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <label className="space-y-1 text-sm font-semibold">DNS antigo
          <Input placeholder="http://servidor-antigo.com:8080" value={oldDns} onChange={(e) => setOldDns(e.target.value)} disabled={running} />
        </label>
        <ArrowRight className="mx-auto hidden h-5 w-5 text-muted-foreground sm:block" />
        <label className="space-y-1 text-sm font-semibold">DNS novo
          <Input placeholder="http://servidor-novo.com:8080" value={newDns} onChange={(e) => setNewDns(e.target.value)} disabled={running} />
        </label>
        {ownDns.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs sm:col-span-3">
            <span className="font-semibold text-muted-foreground">Minhas DNS:</span>
            {ownDns.map((d) => (
              <button key={d.id} type="button" disabled={running} onClick={() => setNewDns(d.url)}
                className={`rounded-full border px-3 py-1 font-semibold hover:bg-muted ${dnsOf(newDns) === dnsOf(d.url) ? "border-primary text-primary" : ""}`}>
                {d.name}
              </button>
            ))}
          </div>
        )}
        {sample && (
          <div className="space-y-1 rounded-lg bg-muted p-3 text-xs sm:col-span-3">
            <div className="break-all text-muted-foreground">Antes: {sample.url}</div>
            <div className="break-all font-semibold">Depois: {swapDns(sample.url, oldDns, newDns)}</div>
          </div>
        )}
      </div>

      {appIds.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-muted-foreground">Trocar só do app:</span>
          <button type="button" disabled={running} onClick={() => pickApp("")}
            className={`rounded-full border px-3 py-1 font-semibold hover:bg-muted ${!appFilter ? "border-primary text-primary" : ""}`}>Todos</button>
          {appIds.map((id) => { const a = findApp(id); return (
            <button key={id} type="button" disabled={running} onClick={() => pickApp(id)}
              className={`flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 font-semibold hover:bg-muted ${appFilter === id ? "border-primary text-primary" : ""}`}>
              {a && <AppLogo app={a} size={20} />}{a?.name ?? id}
            </button>
          ); })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Filtrar por cliente, app ou MAC" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button variant="outline" disabled={!valid || running} onClick={pickMatches}>Marcar os que usam o DNS antigo</Button>
        <Button variant="outline" disabled={running} onClick={() => setPicked(new Set(devices.map((d) => d.c.id)))}>Marcar todos</Button>
        <Button variant="outline" disabled={running} onClick={() => { setPicked(new Set()); setOpen(new Set()); }}>Limpar</Button>
        <Button variant="ghost" onClick={() => setOpen(allOpen ? new Set() : new Set(devices.map((d) => d.c.id)))}><ChevronsUpDown className="mr-1 h-4 w-4" />{allOpen ? "Recolher todas" : "Expandir todas"}</Button>
      </div>

      <div className="divide-y rounded-2xl border bg-card">
        {devices.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">Nenhum aparelho com conexão direta cadastrado.</div>}
        {devices.map(({ c, hits }) => {
          const s = status[c.id];
          const app = findApp(c.appId);
          return (
            <div key={c.id}>
            <label className="flex cursor-pointer items-center gap-3 p-3">
              <Checkbox checked={picked.has(c.id)} onCheckedChange={() => toggle(c.id)} disabled={running} />
              {app && <AppLogo app={app} size={36} />}
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{c.name || "Sem nome"}{c.notes ? <span className="font-normal text-muted-foreground"> · {c.notes}</span> : null}</div>
                <div className="truncate text-xs text-muted-foreground">{app?.name} · {c.mac}{valid ? ` · ${hits} lista(s) no DNS antigo` : ""}</div>
                {isUploadOnlyApp(c.appId) && <p className="mt-1 text-xs text-warning">Só envio: a nova lista será adicionada. Remova a antiga na TV.</p>}
              </div>
              {s && (
                <span className={`flex max-w-[45%] items-center gap-1 text-right text-xs ${s.state === "fail" ? "text-destructive" : s.state === "ok" ? "text-primary" : "text-muted-foreground"}`}>
                  {s.state === "run" && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
                  {s.state === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  {s.state === "fail" && <XCircle className="h-4 w-4 shrink-0" />}
                  {s.msg}
                </span>
              )}
              {c.playlists.length > 0 && (
                <button type="button" aria-label={open.has(c.id) ? "Recolher listas" : "Ver listas"} onClick={(e) => { e.preventDefault(); flip(c.id); }}
                  className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted">
                  {c.playlists.length} lista(s) <ChevronDown className={`h-4 w-4 transition-transform ${open.has(c.id) ? "rotate-180" : ""}`} />
                </button>
              )}
            </label>
            {c.playlists.length > 0 && open.has(c.id) && (
              <div className="space-y-1 pb-3 pl-12 pr-3">
                {c.playlists.map((p) => {
                  const next = valid ? swapDns(p.url, oldDns, newDns) : null;
                  const k = lk(c.id, p.id);
                  return (
                    <label key={p.id} className={`flex items-start gap-2 rounded-lg bg-muted/50 p-2 text-xs ${next ? "cursor-pointer" : "opacity-60"}`}>
                      <Checkbox className="mt-0.5" checked={!!next && picked.has(c.id) && !skipped.has(k)} disabled={!next || running || !picked.has(c.id)} onCheckedChange={() => toggleList(k)} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{p.name || "Lista sem nome"}{!next && valid ? <span className="font-normal text-muted-foreground"> · outro servidor</span> : null}</div>
                        <div className="break-all text-muted-foreground">{p.url}</div>
                        {next && <div className="break-all font-semibold text-primary">→ {next}</div>}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
            </div>
          );
        })}
      </div>

      <div className="sticky bottom-3 flex flex-wrap justify-end gap-2">
        {!running && failed.length > 0 && (
          <Button size="lg" variant="outline" className="bg-background shadow-lg" disabled={!valid} onClick={() => { const ids = new Set(failed); setPicked(ids); void run(ids); }}>
            Tentar apenas as que falharam ({failed.length})
          </Button>
        )}
        <Button size="lg" className="bg-cta text-primary-foreground shadow-lg" disabled={!valid || !picked.size || running} onClick={() => run()}>
          {running ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Trocando...</> : `Trocar DNS em ${picked.size} aparelho(s)`}
        </Button>
      </div>
    </div>
  );
}

import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { LockKeyhole, Search, Save, Store, ImageOff, CalendarDays, ArrowUpRight, ListChecks, ListVideo, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { activationCatalog, ACTIVATION_RELEASED_SLUGS, type ActivationPreference } from "@/lib/activation-store";
import { saveAreaSetting } from "@/lib/admin.functions";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { saveActivationPreference, selectAllActivationPreferences } from "@/lib/activation-store.functions";
import { ActivationPurchaseDialog, type ActivationApp } from "@/components/ActivationPurchaseDialog";
import { filterActivationApps } from "@/lib/activation-history";
import { hasUplistIntegration } from "@/lib/portal-drivers";

const logos = import.meta.glob<{ url: string }>("../assets/activation-logos/*.asset.json", { eager: true, import: "default" });
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
function Logo({ slug, name }: { slug: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const logo = logos[`../assets/activation-logos/${slug}.asset.json`];
  return logo && !failed ? <img src={logo.url} alt={name} loading="lazy" onError={() => setFailed(true)} className="h-12 w-12 shrink-0 rounded-md object-contain" /> : <span title="Logo indisponível" className="grid h-12 w-12 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><ImageOff className="h-5 w-5" /></span>;
}

export function ActivationStore({ preferences }: { preferences: ActivationPreference[] }) {
  const queryClient = useQueryClient();
  const save = useServerFn(saveActivationPreference);
  const selectAll = useServerFn(selectAllActivationPreferences);
  const saveArea = useServerFn(saveAreaSetting);
  const { settings } = useAdministrativeAccess();
  const everyone = settings.find((item) => item.area === "loja-apps")?.enabled ?? false;
  const [audienceBusy, setAudienceBusy] = useState(false);
  async function setAudience(enabled: boolean) {
    if (audienceBusy || enabled === everyone) return;
    setAudienceBusy(true);
    try { await saveArea({ data: { area: "loja-apps", enabled } }); await queryClient.invalidateQueries({ queryKey: ["admin-access"] }); toast.success(enabled ? "Loja liberada para todos os clientes" : "Loja visível somente para você"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setAudienceBusy(false); }
  }
  const actionBusy = useRef(false);
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const apps = useMemo(() => activationCatalog(preferences), [preferences]);
  const selected = apps.filter((app) => app.enabled);
  const filtered = filterActivationApps([...apps].sort((a, b) => Number(b.released) - Number(a.released)), search);
  async function update(slug: string, enabled: boolean, salePrice: number, costPrice: number) {
    if (actionBusy.current) return;
    if (![salePrice, costPrice].every((v) => Number.isFinite(v) && v >= 0)) { toast.error("Informe valores válidos."); return; }
    actionBusy.current = true;
    setBusy(slug);
    try {
      const next = await save({ data: { slug, enabled, salePrice, costPrice } });
      queryClient.setQueriesData({ queryKey: ["activation-catalog"] }, next);
      void queryClient.invalidateQueries({ queryKey: ["activation-storefront"] });
      setDrafts((old) => { const next = { ...old }; delete next[slug]; delete next[`cost:${slug}`]; return next; });
      toast.success("Aplicativo salvo");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { actionBusy.current = false; setBusy(null); }
  }
  async function markAll() {
    if (actionBusy.current) return;
    actionBusy.current = true;
    setBusy("all");
    try {
      const next = await selectAll();
      queryClient.setQueriesData({ queryKey: ["activation-catalog"] }, next);
      void queryClient.invalidateQueries({ queryKey: ["activation-storefront"] });
      toast.success("Todos os aplicativos selecionados");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível selecionar os aplicativos."); }
    finally { actionBusy.current = false; setBusy(null); }
  }
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">Ativar Apps</h1><p className="mt-1 text-sm text-muted-foreground">Catálogo da revenda</p></div><span className="inline-flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning"><LockKeyhole className="h-4 w-4" /> {everyone ? "Aberta para clientes" : "Exclusivo do Owner"}</span></header>
    <div className="grid grid-cols-2 gap-4 border-y border-border py-5 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Aplicativos</p><p className="mt-1 text-2xl font-bold">{apps.length}</p></div><div><p className="text-xs text-muted-foreground">Selecionados</p><p className="mt-1 text-2xl font-bold">{selected.length}</p></div><div><p className="text-xs text-muted-foreground">Margem média</p><p className="mt-1 text-2xl font-bold">{money(selected.length ? selected.reduce((sum, app) => sum + app.salePrice - app.costPrice, 0) / selected.length : 0)}</p></div></div>
    <section aria-label="Visibilidade da loja" className="rounded-lg border bg-card p-4"><h2 className="font-bold">Quem vê a loja</h2><div className="mt-3 grid gap-2 sm:grid-cols-2"><label className={`flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm ${!everyone ? "border-primary/50 bg-primary/10" : ""}`}><input type="radio" name="audience" checked={!everyone} disabled={audienceBusy} onChange={() => void setAudience(false)} /> Somente eu (Owner)</label><label className={`flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm ${everyone ? "border-primary/50 bg-primary/10" : ""}`}><input type="radio" name="audience" checked={everyone} disabled={audienceBusy} onChange={() => void setAudience(true)} /> Todos os clientes {audienceBusy && <Loader2 className="ml-auto h-4 w-4 animate-spin" />}</label></div><p className="mt-2 text-xs text-muted-foreground">{ACTIVATION_RELEASED_SLUGS.length} aplicativos disponíveis para seleção. {everyone ? "Clientes podem comprar pelo Pix; você paga o fornecedor em Histórico de vendas." : "Compras de clientes desativadas."} Permissões individuais no Painel Owner continuam valendo.</p></section>
    <Tabs defaultValue="catalog"><TabsList className="grid w-full grid-cols-2 sm:w-80"><TabsTrigger value="catalog">Catálogo</TabsTrigger><TabsTrigger value="store">Prévia da loja</TabsTrigger></TabsList>
      <TabsContent value="catalog" className="space-y-4"><div className="mt-4 flex flex-col gap-3 sm:flex-row"><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar aplicativos" placeholder="Buscar aplicativo..." value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div><Button variant="outline" disabled={!!busy || selected.length === apps.length} onClick={() => void markAll()}>{busy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4" />}{busy === "all" ? "Selecionando…" : selected.length === apps.length ? "Todos selecionados" : "Marcar todos os apps"}</Button></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{filtered.map((app) => <article key={app.slug} className={`min-w-0 rounded-lg border p-4 ${app.enabled ? "border-primary/40 bg-card" : "border-border bg-muted/30"}`}>
          <div className="flex items-center gap-3"><Logo slug={app.slug} name={app.name} /><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold">{app.name}</h2><p className="mt-1 text-xs text-muted-foreground">{app.fieldType === "MAC_KEY" ? "MAC + Device Key" : "Apenas MAC"}</p></div><Switch aria-label={`Selecionar ${app.name}`} checked={app.enabled} disabled={!!busy} onCheckedChange={(enabled) => void update(app.slug, enabled, app.salePrice, app.costPrice)} /></div>
          {app.enabled ? <div className="mt-4 space-y-2"><div className="grid grid-cols-2 gap-2"><div><label className="block text-xs text-muted-foreground" htmlFor={`cost-${app.slug}`}>Custo (R$)</label><Input id={`cost-${app.slug}`} type="number" min="0" step="0.01" className="mt-1" value={drafts[`cost:${app.slug}`] ?? app.costPrice} disabled={!!busy} onChange={(event) => setDrafts((old) => ({ ...old, [`cost:${app.slug}`]: event.target.value }))} /></div><div><label className="block text-xs text-muted-foreground" htmlFor={`price-${app.slug}`}>Venda (R$)</label><Input id={`price-${app.slug}`} type="number" min="0" step="0.01" className="mt-1" value={drafts[app.slug] ?? app.salePrice} disabled={!!busy} onChange={(event) => setDrafts((old) => ({ ...old, [app.slug]: event.target.value }))} /></div></div><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Margem: {money(Number(drafts[app.slug] ?? app.salePrice) - Number(drafts[`cost:${app.slug}`] ?? app.costPrice))}</p><Button size="sm" variant="outline" aria-label={`Salvar valores de ${app.name}`} disabled={!!busy || (drafts[app.slug] === undefined && drafts[`cost:${app.slug}`] === undefined)} onClick={() => void update(app.slug, app.enabled, Number(drafts[app.slug] ?? app.salePrice), Number(drafts[`cost:${app.slug}`] ?? app.costPrice))}><Save className="h-4 w-4" /> Salvar</Button></div></div> : <div className="mt-4 flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">Custo</span><span>{money(app.costPrice)}</span></div>}
        </article>)}</div>{!filtered.length && <p className="py-10 text-center text-muted-foreground">Nenhum aplicativo encontrado.</p>}
      </TabsContent>
      <TabsContent value="store" className="space-y-4"><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-2 text-sm text-warning"><LockKeyhole className="h-4 w-4 shrink-0" /> Prévia sem compras · {everyone ? "Loja aberta para clientes" : "Loja fechada para clientes"}</p><Button asChild variant="outline"><Link to="/loja-apps">Abrir loja do Owner<ArrowUpRight className="h-4 w-4" /></Link></Button></div><ActivationStorefront apps={selected} previewAllowed /></TabsContent>
    </Tabs>
  </div>;
}

export function ActivationStorefront({ apps, previewAllowed = false, activationSlugs = [], unavailableReason }: { apps: ActivationApp[]; previewAllowed?: boolean; activationSlugs?: string[]; unavailableReason?: string }) {
  const [selectedApp, setSelectedApp] = useState<ActivationApp | null>(null);
  const [search, setSearch] = useState("");
  const filtered = filterActivationApps(apps, search);
  const total = apps.length;
  const countLabel = total === 1 ? "aplicativo disponível" : "aplicativos disponíveis";
  return <>
    <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary"><Store className="h-4 w-4 shrink-0" />{search ? `${filtered.length} de ${total} ${total === 1 ? "aplicativo" : "aplicativos"}` : `${total} ${countLabel}`}</p>
    <div className="relative mb-4"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar aplicativo na loja" placeholder="Buscar aplicativo..." value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">{filtered.map((app) => {
      const lifetime = app.slug.includes("vitalicio");
      return <article key={app.slug} className="store-card relative flex min-w-0 flex-col overflow-hidden rounded-lg">
          <div className="store-card-heading flex flex-1 items-center gap-3 px-4 py-4"><div className="store-card-logo grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg"><Logo slug={app.slug} name={app.name} /></div>
          <div className="min-w-0"><h2 className="break-words text-sm font-extrabold leading-snug">{app.name}</h2><p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{lifetime ? "Licença vitalícia" : "Licença anual · 12 meses"}</p>{hasUplistIntegration(app.slug) && <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary"><ListVideo className="h-3.5 w-3.5 shrink-0" />Envia listas pelo UpLIST</p>}</div></div>
          <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-3"><div className="min-w-0"><p className="text-[11px] font-semibold text-muted-foreground">Valor da licença</p><p className="store-card-price mt-0.5 text-2xl font-extrabold leading-tight">{money(app.salePrice)}</p></div><span aria-hidden className="store-card-mark grid h-8 w-8 shrink-0 place-items-center rounded-md"><Store className="h-4 w-4" /></span></div>
          <div className="px-4 pb-4"><Button variant="outline" disabled={!previewAllowed} onClick={() => setSelectedApp(app)} className="store-card-button h-10 w-full justify-between rounded-md px-3 text-xs font-bold disabled:opacity-60"><span className="inline-flex items-center gap-2"><LockKeyhole className="h-3.5 w-3.5" /> {previewAllowed ? "Preparar ativação" : "Ativação indisponível"}</span><ArrowUpRight className="h-4 w-4 shrink-0" /></Button></div>
      </article>;
    })}</div>
    {!filtered.length && <div className="py-12 text-center text-muted-foreground"><Store className="mx-auto mb-3 h-8 w-8" /><p>{apps.length ? "Nenhum aplicativo encontrado." : "Nenhum aplicativo selecionado."}</p>{search && <Button variant="ghost" className="mt-3" onClick={() => setSearch("")}>Limpar busca</Button>}</div>}
    {selectedApp && previewAllowed && <ActivationPurchaseDialog key={selectedApp.slug} app={selectedApp} activationEnabled={activationSlugs.includes(selectedApp.slug)} unavailableReason={unavailableReason} onClose={() => setSelectedApp(null)} />}
  </>;
}

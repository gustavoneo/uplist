import { useMemo, useState, type CSSProperties } from "react";
import logoHues from "@/lib/activation-logo-hues.json";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LockKeyhole, Search, Save, Store, ImageOff, BadgeCheck, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { activationCatalog, activationStoreAudience, ACTIVATION_RELEASED_SLUGS, type ActivationPreference } from "@/lib/activation-store";
import { saveActivationPreference } from "@/lib/activation-store.functions";
import { ActivationPurchaseDialog, type ActivationApp } from "@/components/ActivationPurchaseDialog";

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
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const apps = useMemo(() => activationCatalog(preferences), [preferences]);
  const selected = apps.filter((app) => app.enabled);
  const filtered = [...apps].sort((a, b) => Number(b.released) - Number(a.released)).filter((app) => app.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  async function update(slug: string, enabled: boolean, salePrice: number, costPrice: number) {
    if (busy) return;
    if (![salePrice, costPrice].every((v) => Number.isFinite(v) && v >= 0)) { toast.error("Informe valores válidos."); return; }
    setBusy(slug);
    try {
      const next = await save({ data: { slug, enabled, salePrice, costPrice } });
      queryClient.setQueriesData({ queryKey: ["activation-catalog"] }, next);
      void queryClient.invalidateQueries({ queryKey: ["activation-storefront"] });
      setDrafts((old) => { const next = { ...old }; delete next[slug]; delete next[`cost:${slug}`]; return next; });
      toast.success("Aplicativo salvo");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(null); }
  }
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">Ativar Apps</h1><p className="mt-1 text-sm text-muted-foreground">Catálogo da revenda</p></div><span className="inline-flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning"><LockKeyhole className="h-4 w-4" /> Exclusivo do Owner</span></header>
    <div className="grid grid-cols-2 gap-4 border-y border-border py-5 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Aplicativos</p><p className="mt-1 text-2xl font-bold">{apps.length}</p></div><div><p className="text-xs text-muted-foreground">Selecionados</p><p className="mt-1 text-2xl font-bold">{selected.length}</p></div><div><p className="text-xs text-muted-foreground">Margem média</p><p className="mt-1 text-2xl font-bold">{money(selected.length ? selected.reduce((sum, app) => sum + app.salePrice - app.costPrice, 0) / selected.length : 0)}</p></div></div>
    <section aria-label="Visibilidade da loja" className="rounded-lg border bg-card p-4"><h2 className="font-bold">Quem vê a loja</h2><div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="flex items-center gap-2 rounded-md border border-primary/50 bg-primary/10 p-3 text-sm"><input type="radio" name="audience" checked={activationStoreAudience() === "owner"} readOnly /> Somente eu (Owner)</label><label className="flex items-center gap-2 rounded-md border p-3 text-sm text-muted-foreground"><input type="radio" name="audience" checked={activationStoreAudience() === "everyone"} disabled readOnly /> Todos os clientes <LockKeyhole className="ml-auto h-4 w-4" /></label></div><p className="mt-2 text-xs text-muted-foreground">{ACTIVATION_RELEASED_SLUGS.length} aplicativos disponíveis para seleção. Compras e ativações continuam desativadas.</p></section>
    <Tabs defaultValue="catalog"><TabsList className="grid w-full grid-cols-2 sm:w-80"><TabsTrigger value="catalog">Catálogo</TabsTrigger><TabsTrigger value="store">Prévia da loja</TabsTrigger></TabsList>
      <TabsContent value="catalog" className="space-y-4"><div className="relative mt-4"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar aplicativos" placeholder="Buscar aplicativo..." value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{filtered.map((app) => <article key={app.slug} className={`min-w-0 rounded-lg border p-4 ${app.enabled ? "border-primary/40 bg-card" : "border-border bg-muted/30"}`}>
          <div className="flex items-center gap-3"><Logo slug={app.slug} name={app.name} /><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold">{app.name}</h2><p className="mt-1 text-xs text-muted-foreground">{app.fieldType === "MAC_KEY" ? "MAC + Device Key" : "Apenas MAC"}</p></div><Switch aria-label={`Selecionar ${app.name}`} checked={app.enabled} disabled={!!busy} onCheckedChange={(enabled) => void update(app.slug, enabled, app.salePrice, app.costPrice)} /></div>
          {app.enabled ? <div className="mt-4 space-y-2"><div className="grid grid-cols-2 gap-2"><div><label className="block text-xs text-muted-foreground" htmlFor={`cost-${app.slug}`}>Custo (R$)</label><Input id={`cost-${app.slug}`} type="number" min="0" step="0.01" className="mt-1" value={drafts[`cost:${app.slug}`] ?? app.costPrice} disabled={!!busy} onChange={(event) => setDrafts((old) => ({ ...old, [`cost:${app.slug}`]: event.target.value }))} /></div><div><label className="block text-xs text-muted-foreground" htmlFor={`price-${app.slug}`}>Venda (R$)</label><Input id={`price-${app.slug}`} type="number" min="0" step="0.01" className="mt-1" value={drafts[app.slug] ?? app.salePrice} disabled={!!busy} onChange={(event) => setDrafts((old) => ({ ...old, [app.slug]: event.target.value }))} /></div></div><div className="flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Margem: {money(Number(drafts[app.slug] ?? app.salePrice) - Number(drafts[`cost:${app.slug}`] ?? app.costPrice))}</p><Button size="sm" variant="outline" aria-label={`Salvar valores de ${app.name}`} disabled={!!busy || (drafts[app.slug] === undefined && drafts[`cost:${app.slug}`] === undefined)} onClick={() => void update(app.slug, app.enabled, Number(drafts[app.slug] ?? app.salePrice), Number(drafts[`cost:${app.slug}`] ?? app.costPrice))}><Save className="h-4 w-4" /> Salvar</Button></div></div> : <div className="mt-4 flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">Custo</span><span>{money(app.costPrice)}</span></div>}
        </article>)}</div>{!filtered.length && <p className="py-10 text-center text-muted-foreground">Nenhum aplicativo encontrado.</p>}
      </TabsContent>
      <TabsContent value="store" className="space-y-4"><p className="mt-4 flex items-center gap-2 text-sm text-warning"><LockKeyhole className="h-4 w-4 shrink-0" /> Loja fechada para clientes · Ativações desativadas</p><ActivationStorefront apps={selected} previewAllowed /></TabsContent>
    </Tabs>
  </div>;
}

export function ActivationStorefront({ apps, previewAllowed = false }: { apps: ActivationApp[]; previewAllowed?: boolean }) {
  const [selectedApp, setSelectedApp] = useState<ActivationApp | null>(null);
  return <>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3">{apps.map((app) => {
      const lifetime = app.slug.includes("vitalicio");
      return <article key={app.slug} data-tone="logo" style={{ "--logo-hue": String((logoHues as Record<string, number>)[app.slug] ?? 220) } as CSSProperties} className="store-card relative min-w-0 overflow-hidden rounded-xl p-3.5">
        <span aria-hidden className="store-card-glow" />
        <div className="relative space-y-2.5">
          <div className="flex items-center gap-3"><div className="store-card-logo grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl"><Logo slug={app.slug} name={app.name} /></div>
          <div className="min-w-0"><h2 className="flex items-center gap-1.5 break-words text-sm font-black uppercase tracking-tight">{app.name}<BadgeCheck className="store-card-accent h-4 w-4 shrink-0" aria-label="Verificado" /></h2><p className="text-xs text-muted-foreground">{lifetime ? "Licença vitalícia" : "Licença anual"}</p></div></div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5"><p className="store-card-price text-xl font-black tracking-tight">{money(app.salePrice)}</p><span className="store-card-chip inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-bold"><CalendarDays className="h-3.5 w-3.5" />{lifetime ? "Vitalício" : "12 Meses"}</span></div>
          <Button disabled={!previewAllowed} onClick={() => setSelectedApp(app)} className="store-card-button h-9 w-full rounded-lg text-xs font-bold disabled:opacity-100"><LockKeyhole className="h-3.5 w-3.5" /> {previewAllowed ? "Preparar ativação" : "Ativação indisponível"}</Button>
        </div>
      </article>;
    })}</div>
    {!apps.length && <div className="py-12 text-center text-muted-foreground"><Store className="mx-auto mb-3 h-8 w-8" /><p>Nenhum aplicativo selecionado.</p></div>}
    {selectedApp && previewAllowed && <ActivationPurchaseDialog key={selectedApp.slug} app={selectedApp} onClose={() => setSelectedApp(null)} />}
  </>;
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ImageUp, Palette, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { BRAND_LOGO_KEY, BRANDING_KEY, logoFileError, prepareLogo, THEME_PRESETS, type Branding } from "@/lib/brand-logo";

export const Route = createFileRoute("/_authenticated/personalizacao")({
  head: () => ({
    meta: [
      { title: "Personalização — UpLIST" },
      { name: "description", content: "Coloque sua logo, seu nome e suas cores no UpLIST." },
      { property: "og:title", content: "Personalização — UpLIST" },
      { property: "og:description", content: "Deixe o UpLIST com a cara da sua revenda." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BrandPage,
});

const COLORS: { k: "primary" | "menu" | "accent" | "menuText" | "cta"; label: string; def: string }[] = [
  { k: "primary", label: "Cor principal (botões e destaques)", def: "#2f7ff0" },
  { k: "cta", label: "Botões de ação (Enviar, Trocar)", def: "#3b6fe0" },
  { k: "menu", label: "Fundo do menu lateral", def: "#141b33" },
  { k: "menuText", label: "Texto do menu", def: "#f2f4fa" },
  { k: "accent", label: "Cor de destaque (ícones)", def: "#f08c2e" },
];
const SWATCHES = ["#2f7ff0", "#0ea5e9", "#10b981", "#84cc16", "#facc15", "#f97316", "#e11d48", "#ec4899", "#a855f7", "#64748b", "#141b33", "#ffffff"];
const RADII = [{ v: "0.25rem", l: "Retos" }, { v: "0.85rem", l: "Padrão" }, { v: "1.4rem", l: "Bem redondos" }];

function BrandPage() {
  const [logo, setLogo] = useCloudStore<string>(BRAND_LOGO_KEY, "");
  const [brand, setBrand, ready] = useCloudStore<Branding>(BRANDING_KEY, {});
  const [name, setName] = useState("");
  useEffect(() => { if (ready) setName(brand.name ?? ""); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (f?: File) => {
    if (!f) return;
    const err = logoFileError(f);
    if (err) { toast.error(err); return; }
    prepareLogo(f).then((u) => { setLogo(u); toast.success("Logo salva sem fundo"); }).catch((e) => toast.error((e as Error).message));
  };
  const setColor = (k: keyof Branding, v: string) => setBrand((b) => ({ ...b, [k]: v }));

  return (
    <div className="w-full space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Palette className="h-6 w-6 text-primary" /> Personalização</h1>
        <p className="text-sm text-muted-foreground">Deixe o app com a sua cara. Só a sua conta vê essas mudanças.</p>
      </div>

      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <h2 className="font-bold">Minha logo</h2>
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="grid h-36 w-36 place-items-center rounded-xl border bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
            {logo ? <img src={logo} alt="Sua logo" className="max-h-32 max-w-32 object-contain" /> : <span className="text-xs text-muted-foreground">Sem logo</span>}
          </div>
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">PNG ou JPG — o fundo é removido e o tamanho ajustado automaticamente.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild><label className="cursor-pointer">
                <ImageUp className="mr-2 h-4 w-4" />{logo ? "Trocar logo" : "Enviar logo"}
                <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              </label></Button>
              {logo && <Button variant="outline" onClick={() => { setLogo(""); toast.success("Logo removida"); }}><Trash2 className="mr-2 h-4 w-4" />Voltar à logo UpLIST</Button>}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-5">
        <h2 className="font-bold">Nome ao lado da logo</h2>
        <div className="flex flex-wrap gap-2">
          <Input className="max-w-sm" maxLength={30} placeholder="Ex: Gustavo TV" value={name} onChange={(e) => setName(e.target.value)} />
          <Button onClick={() => { setBrand((b) => ({ ...b, name: name.trim() })); toast.success("Nome salvo"); }}>Salvar nome</Button>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-5">
        <h2 className="font-bold">Temas prontos</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEME_PRESETS.map((t) => (
            <button key={t.id} type="button" onClick={() => { setBrand((b) => ({ ...(b.name ? { name: b.name } : {}), ...(b.radius ? { radius: b.radius } : {}), ...t.colors })); toast.success(`Tema ${t.label} aplicado`); }}
              className="overflow-hidden rounded-xl border text-left text-sm font-bold transition hover:ring-2 hover:ring-primary">
              <div className="flex h-10">
                {[t.colors.menu, t.colors.primary, t.colors.cta, t.colors.accent].map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
              </div>
              <div className="px-3 py-2">{t.label}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-5">
        <h2 className="font-bold">Cantos dos cartões e botões</h2>
        <div className="flex flex-wrap gap-2">
          {RADII.map((r) => <Button key={r.v} variant={(brand.radius ?? "0.85rem") === r.v ? "default" : "outline"} style={{ borderRadius: r.v }} onClick={() => setColor("radius", r.v)}>{r.l}</Button>)}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">Cores do app (personalizadas)</h2>
          <Button variant="ghost" size="sm" onClick={() => setBrand((b) => (b.name ? { name: b.name } : {}))}><RotateCcw className="mr-1 h-4 w-4" />Tema original UpLIST</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COLORS.map((c) => {
            const cur = brand[c.k] || c.def;
            return (
            <div key={c.k} className="space-y-2 rounded-xl border p-3">
              <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span>{c.label}</span>
                {brand[c.k] && <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setBrand((b) => { const n = { ...b }; delete n[c.k]; return n; })}>Original</button>}
              </div>
              <div className="flex items-center gap-2">
                <input type="color" aria-label={c.label} className="h-10 w-12 shrink-0 cursor-pointer rounded border-0 bg-transparent" value={cur} onChange={(e) => setColor(c.k, e.target.value)} />
                <Input className="font-mono uppercase" maxLength={7} value={cur} onChange={(e) => { const v = e.target.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) setColor(c.k, v.toLowerCase()); }} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SWATCHES.map((sw) => <button key={sw} type="button" aria-label={sw} title={sw} onClick={() => setColor(c.k, sw)} className={`h-6 w-6 rounded-full border ${cur === sw ? "ring-2 ring-primary ring-offset-1" : ""}`} style={{ background: sw }} />)}
              </div>
            </div>
          ); })}
          ))}
        </div>
      </section>
    </div>
  );
}

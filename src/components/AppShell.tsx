import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { ListVideo, Radar, Menu, X, Users, Sparkles, Repeat, Moon, Sun, PanelLeftClose, PanelLeftOpen, LogOut, ExternalLink, Globe, DatabaseBackup, Palette, ArrowRightLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Access } from "@/lib/subscription";
import { useEffect, useState, type ReactNode } from "react";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { BRAND_LOGO_KEY, BRANDING_KEY, brandingVars, type Branding } from "@/lib/brand-logo";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { areaAvailable } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { MySubscription } from "@/components/MySubscription";
import { ResaleNavLinks } from "@/components/ResaleNavLinks";
import type { LicenseState } from "@/lib/license";
import { isDirectLicense } from "@/lib/commercial-license";

const NAV = [
  { to: "/clientes", label: "Clientes", hint: "Cadastro e dispositivos", icon: Users },
  { to: "/", label: "Carregar Playlists", hint: "Gerencie listas no app", icon: ListVideo },
  { to: "/troca-dns", label: "Troca de DNS", hint: "Trocar servidor em massa", icon: Repeat },
  { to: "/dns-propria", label: "DNS Própria", hint: "Suas DNS salvas", icon: Globe },
  { to: "/m3u", label: "Testes de M3U", hint: "Diagnóstico completo", icon: Radar },
  { to: "/manual-apps", label: "Ativação Manual", hint: "Apps com envio pelo site", icon: ExternalLink },
  { to: "/backups", label: "Backups", hint: "Nuvem e restauração", icon: DatabaseBackup },
  { to: "/personalizacao", label: "Personalização", hint: "Logo, nome e cores", icon: Palette },
  { to: "/troca-servidor", label: "Troca de Servidor", hint: "Clientes do seu painel", icon: ArrowRightLeft },
  { to: "/migracao", label: "Migração (M3U)", hint: "Importar listas de outro painel", icon: ArrowRightLeft },
  { to: "/paineis", label: "Painéis", hint: "Conexões de servidores", icon: DatabaseBackup },
] as const;

function Logo({ collapsed, src }: { collapsed?: boolean; src: string }) {
  return collapsed ? (
    <img src={src} alt="Logo" className="mx-auto h-10 w-auto object-contain" />
  ) : (
    <img src={src} alt="Logo" className="mx-auto h-20 w-auto object-contain drop-shadow-[0_8px_20px_var(--color-primary)]" />
  );
}

function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("uplist-theme", next ? "dark" : "light"); } catch { /* ignore */ }
  };
  return { dark, toggle };
}

export function AppShell({ children, email, access, license = null }: { children: ReactNode; email: string; access: Access & { allowed: true }; license?: LicenseState | null }) {
  const { master, settings, permissions } = useAdministrativeAccess();
  const subscriptionVisible = license?.model !== "owner" && license?.model !== "commercial_master";
  const navigate = useNavigate();
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const [open, setOpen] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const pathname = useLocation({ select: (l) => l.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const { dark, toggle } = useTheme();
  const [brand] = useCloudStore<string>(BRAND_LOGO_KEY, "");
  const logoSrc = brand || iconAsset.url;
  const [branding] = useCloudStore<Branding>(BRANDING_KEY, {});
  useEffect(() => {
    const vars = brandingVars(branding), root = document.documentElement;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    return () => Object.keys(vars).forEach((k) => root.style.removeProperty(k));
  }, [branding]);
  const brandName = branding.name?.trim();
  useEffect(() => { try { setCollapsed(localStorage.getItem("uplist-menu") === "mini"); } catch { /* ignore */ } }, []);
  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("uplist-menu", next ? "mini" : "full"); } catch { /* ignore */ }
  };

  const nav = (mini: boolean) => (
    <nav className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain -mx-4 px-4">
      {!mini && <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/40">Menu</div>}
      {NAV.filter((n) => areaAvailable(n.to, settings, master, permissions)).map((n) => (
        <Link
          key={n.to}
          to={n.to}
          title={mini ? n.label : undefined}
          onClick={() => setOpen(false)}
          activeOptions={{ exact: true }}
          className={`group relative flex items-center gap-3 rounded-xl py-2.5 text-sidebar-foreground/70 transition-all hover:bg-sidebar-accent hover:text-sidebar-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground data-[status=active]:[&_.ico]:bg-logo data-[status=active]:[&_.ico]:shadow-logo data-[status=active]:[&_.bar]:opacity-100 ${mini ? "justify-center px-0" : "px-3"}`}
        >
          <span className="bar absolute -left-4 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-full bg-logo opacity-0 transition-opacity" />
          <span className="ico grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sidebar-foreground/5 transition-all group-hover:bg-sidebar-foreground/10">
            <n.icon className="h-4 w-4" />
          </span>
          {!mini && (
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-bold">{n.label}</span>
              <span className="text-[11px] text-sidebar-foreground/45">{n.hint}</span>
            </span>
          )}
        </Link>
      ))}
      <ResaleNavLinks mini={mini} owner={master} onNavigate={() => setOpen(false)} />
      {master && <Link to="/master" onClick={() => setOpen(false)} title="Owner" className="mt-3 flex items-center gap-3 border-t border-sidebar-border px-3 py-3 text-sm font-bold text-sidebar-foreground"><Users className="h-5 w-5 shrink-0" />{!mini && "Owner"}</Link>}
    </nav>
  );

  const ThemeBtn = ({ mini }: { mini: boolean }) => (
    <button onClick={toggle} title={dark ? "Modo claro" : "Modo escuro"}
      className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-bold text-sidebar-foreground/70 transition-all hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "justify-center" : "px-3"}`}>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sidebar-foreground/5">
        {dark ? <Sun className="h-4 w-4 text-highlight" /> : <Moon className="h-4 w-4" />}
      </span>
      {!mini && (dark ? "Modo claro" : "Modo escuro")}
    </button>
  );

  return (
    <div className={`min-h-screen md:grid md:transition-[grid-template-columns] md:duration-300 ${collapsed ? "md:grid-cols-[84px_1fr]" : "md:grid-cols-[272px_1fr]"}`}>
      <aside className="relative hidden bg-sidebar-grad p-4 md:sticky md:top-[var(--license-banner-height,0px)] md:flex md:h-[calc(100dvh-var(--license-banner-height,0px))] md:flex-col md:gap-6 md:py-6">
        <button onClick={toggleCollapse} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}
          className="absolute -right-3 top-1/2 z-10 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-glow hover:bg-sidebar-accent">
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </button>
        <Logo collapsed={collapsed} src={logoSrc} />
        {brandName && !collapsed && <div className="-mt-3 truncate text-center text-lg font-black text-sidebar-foreground">{brandName}</div>}
        {nav(collapsed)}
        <div className="mt-auto shrink-0 space-y-3">
          {subscriptionVisible && <Button variant="ghost" title="Minha Assinatura" onClick={() => setSubscriptionOpen(true)} className={`w-full text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground ${collapsed ? "px-0" : "justify-start"}`}><Sparkles className="h-4 w-4 shrink-0" />{!collapsed && "Minha Assinatura"}</Button>}
          <ThemeBtn mini={collapsed} />
          {!collapsed && (
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-sidebar-foreground"><Sparkles className="h-4 w-4 shrink-0 text-highlight" /> {subscriptionVisible ? license?.plan_name || (access.kind === "trial" ? "Teste grátis" : "Minha Assinatura") : "Owner"}</div>
              <p className="mt-1 text-xs text-sidebar-foreground/55">
                {!subscriptionVisible ? "Administração da plataforma" : access.kind === "trial" ? `${access.daysLeft} dia(s) restante(s) de teste.` : `Ativo até ${access.endsAt.toLocaleDateString("pt-BR")}.`}
              </p>
              <p className="mt-2 truncate text-[11px] text-sidebar-foreground/45" title={email}>{email}</p>
            </div>
          )}
          <button onClick={signOut} title="Sair"
            className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-sm font-bold text-sidebar-foreground/70 transition-all hover:bg-sidebar-accent hover:text-sidebar-foreground ${collapsed ? "justify-center" : "px-3"}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sidebar-foreground/5"><LogOut className="h-4 w-4" /></span>
            {!collapsed && "Sair"}
          </button>
          <div className={`flex items-center gap-2 text-xs text-sidebar-foreground/55 ${collapsed ? "justify-center" : "px-2"}`} title="Servidor online">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-success" /></span>
            {!collapsed && "Servidor online"}
          </div>
        </div>
      </aside>
      <header className="sticky top-[var(--license-banner-height,0px)] z-30 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar-grad px-3 md:hidden">
        <button aria-label="Abrir menu" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl bg-sidebar-foreground/5 text-sidebar-foreground">
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-black tracking-wide text-sidebar-foreground">{NAV.find((n) => n.to === pathname)?.label ?? "UpLIST"}</span>
        <img src={logoSrc} alt="UpLIST" className="h-9 w-auto object-contain" />
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col gap-4 overflow-hidden bg-sidebar-grad p-4 pt-5 shadow-2xl animate-in slide-in-from-left duration-200">
            <div className="flex shrink-0 items-center justify-between">
              <div className="flex min-w-0 items-center gap-2"><img src={logoSrc} alt="Logo" className="h-11 w-auto object-contain" />{brandName && <span className="truncate font-black text-sidebar-foreground">{brandName}</span>}</div>
              <button aria-label="Fechar menu" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-xl bg-sidebar-foreground/5 text-sidebar-foreground"><X className="h-5 w-5" /></button>
            </div>
            {nav(false)}
            <div className="mt-auto shrink-0 space-y-2">
              <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3">
                <div className="flex items-center gap-2 text-sm font-bold text-sidebar-foreground"><Sparkles className="h-4 w-4 shrink-0 text-highlight" /> {subscriptionVisible ? license?.plan_name || (access.kind === "trial" ? "Teste grátis" : "Minha Assinatura") : "Owner"}</div>
                <p className="mt-1 truncate text-[11px] text-sidebar-foreground/55">{email}</p>
              </div>
              {subscriptionVisible && <Button variant="ghost" className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground" onClick={() => { setOpen(false); setSubscriptionOpen(true); }}><Sparkles className="h-4 w-4" />Minha Assinatura</Button>}
              <ThemeBtn mini={false} />
              <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-sidebar-foreground/70 hover:bg-sidebar-accent">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-sidebar-foreground/5"><LogOut className="h-4 w-4" /></span> Sair
              </button>
            </div>
          </aside>
        </div>
      )}
      <main className="mx-auto w-full min-w-0 p-3 pb-10 sm:p-4 md:p-8">{children}</main>
      {subscriptionVisible && <MySubscription license={license} open={subscriptionOpen} onOpenChange={setSubscriptionOpen} />}
    </div>
  );
}

export function AppBadge({ initials, hue, size = 40 }: { initials: string; hue: number; size?: number }) {
  return (
    <div
      className="grid shrink-0 place-items-center rounded-lg text-xs font-bold text-foreground"
      style={{ width: size, height: size, background: `oklch(0.45 0.15 ${hue})` }}
    >
      {initials}
    </div>
  );
}

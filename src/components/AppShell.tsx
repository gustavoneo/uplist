import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { ListVideo, Radar, Menu, X, Users, Sparkles, Repeat, Moon, Sun, PanelLeftClose, PanelLeftOpen, LogOut, ExternalLink, Globe, DatabaseBackup, Palette, ArrowRightLeft, Store, Zap } from "lucide-react";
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
import { PendingSalesBadge, usePendingSupplierSales } from "@/components/PendingSalesAlert";
import { ResaleNavLinks } from "@/components/ResaleNavLinks";
import { OwnerTabs, OWNER_PATHS } from "@/components/OwnerTabs";
import type { LicenseState } from "@/lib/license";
import { ResaleNetworkShell } from "@/components/ResaleNetworkShell";
import { NotificationBell } from "@/components/NotificationCenter";

const NAV = [
  { to: "/clientes", label: "Clientes", hint: "Cadastro e dispositivos", icon: Users },
  { to: "/", label: "Carregar Playlists", hint: "Gerencie listas no app", icon: ListVideo },
  { to: "/troca-dns", label: "Troca de DNS", hint: "Trocar servidor em massa", icon: Repeat },
  { to: "/dns-propria", label: "DNS Própria", hint: "Suas DNS salvas", icon: Globe },
  { to: "/m3u", label: "Testes de M3U", hint: "Diagnóstico completo", icon: Radar },
  { to: "/manual-apps", label: "Ativação Manual", hint: "Apps com envio pelo site", icon: ExternalLink },
  { to: "/backups", label: "Backups", hint: "Nuvem e restauração", icon: DatabaseBackup },
  { to: "/personalizacao", label: "Personalização", hint: "Logo, nome e cores", icon: Palette },
  { to: "/gerar-teste", label: "Gerar Teste", hint: "Testes dos seus painéis", icon: Zap },
  { to: "/troca-servidor", label: "Troca de Servidor", hint: "Clientes do seu painel", icon: ArrowRightLeft },
  { to: "/migracao", label: "Migração (M3U)", hint: "Importar listas de outro painel", icon: ArrowRightLeft },
  { to: "/paineis", label: "Painéis", hint: "Conexões de servidores", icon: DatabaseBackup },
  { to: "/loja-apps", label: "Loja de Apps", hint: "Ativações de aplicativos", icon: Store },
] as const;

function Logo({ collapsed, src }: { collapsed?: boolean; src: string }) {
  return collapsed ? (
    <img src={src} alt="Logo" className="mx-auto h-12 max-w-full object-contain" />
  ) : (
    <img src={src} alt="Logo" className="mx-auto h-auto w-[70%] object-contain" />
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
  const pendingSales = usePendingSupplierSales(master);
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

  const groups = [
    { label: "Clientes e listas", paths: ["/clientes", "/", "/troca-dns", "/dns-propria"] },
    { label: "Servidores", paths: ["/paineis", "/gerar-teste", "/troca-servidor", "/migracao"] },
    { label: "Ferramentas", paths: ["/m3u", "/manual-apps", "/loja-apps", "/backups", "/personalizacao"] },
  ];
  const nav = (mini: boolean) => (
    <nav aria-label="Menu principal" className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-2">
      {groups.map((group) => {
        const items = group.paths.flatMap((path) => NAV.filter((n) => n.to === path && areaAvailable(n.to, settings, master, permissions)));
        if (!items.length) return null;
        return <div key={group.label} className="space-y-1">
          {!mini && <p className="px-3 pb-1 text-[10px] font-bold uppercase text-sidebar-foreground/45">{group.label}</p>}
          {mini && <div className="mx-2 border-t border-sidebar-border" />}
          {items.map((n) => <Button key={n.to} asChild variant="ghost" className={`h-8 w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "px-0" : "justify-start px-3"}`}>
            <Link to={n.to} title={n.label} style={{ position: "relative" }} aria-label={n.label} onClick={() => setOpen(false)} activeOptions={{ exact: true }} className="data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground data-[status=active]:font-bold">
              <n.icon className="h-4 w-4 shrink-0" />{!mini && <span className="min-w-0 truncate">{n.label}</span>}{n.to === "/loja-apps" && <PendingSalesBadge count={pendingSales} mini={mini} />}
            </Link>
          </Button>)}
        </div>;
      })}
      <div className="space-y-1">
        <ResaleNavLinks mini={mini} owner={master} onNavigate={() => setOpen(false)} />
        {master && <Button asChild variant="ghost" className={`h-8 w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "px-0" : "justify-start px-3"}`}><Link to="/master" onClick={() => setOpen(false)} title="Painel Owner" aria-label="Painel Owner" className="data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground"><Users className="h-4 w-4 shrink-0" />{!mini && "Painel Owner"}</Link></Button>}
        {master && <Button asChild variant="ghost" className={`h-8 w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "px-0" : "justify-start px-3"}`}><Link to="/rede-revenda" onClick={() => setOpen(false)} title="Rede de revenda" aria-label="Rede de revenda"><Users className="h-4 w-4 shrink-0" />{!mini && "Rede de revenda"}</Link></Button>}
      </div>
    </nav>
  );

  const ThemeBtn = ({ mini }: { mini: boolean }) => (
    <Button variant="ghost" size={mini ? "icon" : "default"} onClick={toggle} aria-label={dark ? "Modo claro" : "Modo escuro"} title={dark ? "Modo claro" : "Modo escuro"}
      className={`text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "w-full" : "justify-start px-3"}`}>
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {!mini && (dark ? "Modo claro" : "Modo escuro")}
    </Button>
  );
  const account = (mini: boolean) => <div className="shrink-0 border-t border-sidebar-border pt-3 space-y-2">
    {!mini && <div className="px-3"><div className="flex min-w-0 items-center gap-2 text-xs font-bold text-sidebar-foreground"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" /><span className="min-w-0 truncate">{subscriptionVisible ? license?.plan_name || (access.kind === "trial" ? "Teste grátis" : "Minha Assinatura") : master ? "Owner" : "Master"}</span></div><p className="mt-1 truncate text-[11px] text-sidebar-foreground/50" title={email}>{email}</p></div>}
    {subscriptionVisible && <Button variant="ghost" title="Minha Assinatura" aria-label="Minha Assinatura" onClick={() => { setOpen(false); setSubscriptionOpen(true); }} className={`h-8 w-full text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "px-0" : "justify-start px-3"}`}><Sparkles className="h-4 w-4 shrink-0" />{!mini && "Minha Assinatura"}</Button>}
    <div className={mini ? "space-y-1" : "grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1"}><ThemeBtn mini={mini} /><NotificationBell className={`h-9 text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "w-full" : "w-9"}`} /><Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair" title="Sair" className={`text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "w-full" : ""}`}><LogOut className="h-4 w-4" /></Button></div>
  </div>;

  if (master && (pathname === "/rede-revenda" || pathname.startsWith("/rede-revenda/"))) return <ResaleNetworkShell email={email} onSignOut={signOut}>{children}</ResaleNetworkShell>;

  if (master && OWNER_PATHS.includes(pathname)) return (
    <div className="dashboard-workspace master-refresh owner-management min-h-screen min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex min-w-0 items-center gap-2">
          <img src={iconAsset.url} alt="UpLIST" className="h-9 w-9 shrink-0 object-contain" />
          <div className="min-w-0"><p className="text-sm font-bold">Área do Owner</p><p className="max-w-64 truncate text-xs text-muted-foreground" title={email}>{email}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button asChild variant="outline" size="sm"><Link to="/rede-revenda"><Users className="h-4 w-4" />Rede de revenda</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/clientes"><ExternalLink className="h-4 w-4" />Abrir UpLIST</Link></Button>
          <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? "Modo claro" : "Modo escuro"} title={dark ? "Modo claro" : "Modo escuro"}>{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>
          <NotificationBell />
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair" title="Sair"><LogOut className="h-4 w-4" /></Button>
        </div>
      </div>
      <OwnerTabs />
      <main className="min-w-0">{children}</main>
    </div>
  );

  return (
    <div className={`min-h-screen md:grid md:transition-[grid-template-columns] md:duration-300 motion-reduce:transition-none ${collapsed ? "md:grid-cols-[64px_minmax(0,1fr)]" : "md:grid-cols-[248px_minmax(0,1fr)]"}`}>
      <aside className="relative hidden bg-sidebar p-3 md:sticky md:top-[var(--license-banner-height,0px)] md:flex md:h-[calc(100dvh-var(--license-banner-height,0px))] md:flex-col md:gap-4 md:py-4">
        <Button variant="ghost" size="icon" onClick={toggleCollapse} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}
          className="absolute -right-3 top-1/2 z-10 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-glow hover:bg-sidebar-accent">
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </Button>
        <Logo collapsed={collapsed} src={logoSrc} />
        {brandName && !collapsed && <div className="-mt-3 truncate text-center text-lg font-black text-sidebar-foreground">{brandName}</div>}
        {nav(collapsed)}
        {account(collapsed)}
      </aside>
      <header className="sticky top-[var(--license-banner-height,0px)] z-30 grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-sidebar-border bg-sidebar-grad px-3 md:hidden">
        <Button variant="ghost" size="icon" aria-label="Abrir menu" onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl bg-sidebar-foreground/5 text-sidebar-foreground">
          <Menu className="h-5 w-5" />
        </Button>
        <span className="min-w-0 truncate text-center text-sm font-black text-sidebar-foreground">{NAV.find((n) => n.to === pathname)?.label ?? ({ "/owner/apps": "Ativar Apps", "/loja-apps": "Loja de Apps", "/owner/revendedores": "Rede de revenda", "/owner/configuracoes": "Configurações", "/master": "Painel Owner", "/revenda": "Revenda" } as Record<string, string>)[pathname] ?? "UpLIST"}</span>
        <div className="flex items-center gap-1"><NotificationBell className="h-10 w-10 rounded-xl text-sidebar-foreground" /><img src={logoSrc} alt="UpLIST" className="h-11 w-11 object-contain" /></div>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <Button variant="ghost" aria-label="Fechar menu" className="absolute inset-0 h-full w-full rounded-none bg-background/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col gap-4 overflow-hidden bg-sidebar p-3 pt-4 shadow-2xl animate-in slide-in-from-left duration-200 motion-reduce:animate-none">
            <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <div className="flex min-w-0 items-center gap-2"><img src={logoSrc} alt="Logo" className="h-14 w-14 shrink-0 object-contain" />{brandName && <span className="min-w-0 truncate font-black text-sidebar-foreground">{brandName}</span>}</div>
              <Button variant="ghost" size="icon" aria-label="Fechar menu" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-xl bg-sidebar-foreground/5 text-sidebar-foreground"><X className="h-5 w-5" /></Button>
            </div>
            {nav(false)}
            {account(false)}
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

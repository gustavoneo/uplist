import { Link, useNavigate } from "@tanstack/react-router";
import { ListVideo, Radar, Menu, X, Users, Sparkles, Moon, Sun, PanelLeftClose, PanelLeftOpen, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Access } from "@/lib/subscription";
import { useEffect, useState, type ReactNode } from "react";
import iconAsset from "@/assets/uplist_mark.png.asset.json";

const NAV = [
  { to: "/", label: "Carregar Playlists", hint: "Gerencie listas no app", icon: ListVideo },
  { to: "/clientes", label: "Clientes", hint: "Cadastro e dispositivos", icon: Users },
  { to: "/m3u", label: "Testes de M3U", hint: "Diagnóstico completo", icon: Radar },
] as const;

function Logo({ collapsed }: { collapsed?: boolean }) {
  return collapsed ? (
    <img src={iconAsset.url} alt="UpLIST" className="mx-auto h-10 w-auto object-contain" />
  ) : (
    <img src={iconAsset.url} alt="UpLIST" className="mx-auto h-20 w-auto object-contain drop-shadow-[0_8px_20px_var(--color-primary)]" />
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

export function AppShell({ children, email, access }: { children: ReactNode; email: string; access: Access & { allowed: true } }) {
  const navigate = useNavigate();
  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { dark, toggle } = useTheme();
  useEffect(() => { try { setCollapsed(localStorage.getItem("uplist-menu") === "mini"); } catch { /* ignore */ } }, []);
  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("uplist-menu", next ? "mini" : "full"); } catch { /* ignore */ }
  };

  const nav = (mini: boolean) => (
    <nav className="flex flex-col gap-1.5">
      {!mini && <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/40">Menu</div>}
      {NAV.map((n) => (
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
      <aside className="relative hidden bg-sidebar-grad p-4 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:gap-6 md:py-6">
        <button onClick={toggleCollapse} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}
          className="absolute -right-3 top-1/2 z-10 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-glow hover:bg-sidebar-accent">
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </button>
        <Logo collapsed={collapsed} />
        {nav(collapsed)}
        <div className="mt-auto space-y-3">
          <ThemeBtn mini={collapsed} />
          {!collapsed && (
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-sidebar-foreground"><Sparkles className="h-4 w-4 text-highlight" /> {access.kind === "trial" ? "Teste grátis" : "Plano Premium"}</div>
              <p className="mt-1 text-xs text-sidebar-foreground/55">
                {access.kind === "trial" ? `${access.daysLeft} dia(s) restante(s) de teste.` : `Ativo até ${access.endsAt.toLocaleDateString("pt-BR")}.`}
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
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar-grad p-3 md:hidden">
        <img src={iconAsset.url} alt="UpLIST" className="h-9 w-auto object-contain" />
        <div className="flex items-center gap-1">
          <button aria-label="Sair" onClick={signOut} className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent"><LogOut className="h-5 w-5" /></button>
          <button aria-label="Alternar tema" onClick={toggle} className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent">
            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button aria-label="Menu" onClick={() => setOpen(!open)} className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>
      {open && <div className="sticky top-[72px] z-20 bg-sidebar p-4 shadow-lg md:hidden">{nav(false)}</div>}
      <main className="mx-auto w-full min-w-0 max-w-[1500px] p-4 md:p-8">{children}</main>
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

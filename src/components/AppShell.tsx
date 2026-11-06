import { Link } from "@tanstack/react-router";
import { ListVideo, Radar, Menu, X, Users, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";

const NAV = [
  { to: "/", label: "Carregar Playlists", hint: "Gerencie listas no app", icon: ListVideo },
  { to: "/clientes", label: "Clientes", hint: "Cadastro e dispositivos", icon: Users },
  { to: "/m3u", label: "Testes de M3U", hint: "Diagnóstico completo", icon: Radar },
] as const;

function Logo() {
  return (
    <div className="flex items-center gap-3 px-2">
      <div className="relative grid h-11 w-11 place-items-center rounded-2xl bg-brand shadow-glow">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-primary-foreground" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 19V6" /><path d="m6 11 6-6 6 6" /><path d="M5 21h14" />
        </svg>
      </div>
      <div>
        <div className="text-xl font-black leading-none tracking-tight text-sidebar-foreground">Up<span className="text-brand">LIST</span></div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/50">IPTV Manager</div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-1.5">
      <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/40">Menu</div>
      {NAV.map((n) => (
        <Link
          key={n.to}
          to={n.to}
          onClick={() => setOpen(false)}
          activeOptions={{ exact: true }}
          className="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sidebar-foreground/70 transition-all hover:bg-sidebar-accent hover:text-sidebar-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground data-[status=active]:[&_.ico]:bg-brand data-[status=active]:[&_.ico]:shadow-glow data-[status=active]:[&_.bar]:opacity-100"
        >
          <span className="bar absolute -left-4 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-full bg-brand opacity-0 transition-opacity" />
          <span className="ico grid h-9 w-9 place-items-center rounded-lg bg-sidebar-foreground/5 transition-all group-hover:bg-sidebar-foreground/10">
            <n.icon className="h-4 w-4" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-bold">{n.label}</span>
            <span className="text-[11px] text-sidebar-foreground/45">{n.hint}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen md:grid md:grid-cols-[272px_1fr]">
      <aside className="hidden bg-sidebar-grad p-4 md:sticky md:top-0 md:flex md:h-screen md:flex-col md:gap-8 md:py-6">
        <Logo />
        {nav}
        <div className="mt-auto space-y-3">
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-sidebar-foreground"><Sparkles className="h-4 w-4 text-highlight" /> Plano Premium</div>
            <p className="mt-1 text-xs text-sidebar-foreground/55">Integração direta com mais de 130 aplicativos.</p>
          </div>
          <div className="flex items-center gap-2 px-2 text-xs text-sidebar-foreground/55">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-success" /></span>
            Servidor online
          </div>
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-sidebar-grad p-3 md:hidden">
        <Logo />
        <button aria-label="Menu" onClick={() => setOpen(!open)} className="rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && <div className="sticky top-[68px] z-20 bg-sidebar p-4 shadow-lg md:hidden">{nav}</div>}
      <main className="mx-auto w-full max-w-[1500px] p-4 md:p-8">{children}</main>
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

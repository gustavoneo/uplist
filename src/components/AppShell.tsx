import { Link } from "@tanstack/react-router";
import { ListVideo, Radar, Tv2, Menu, X, Users } from "lucide-react";
import { useState, type ReactNode } from "react";

const NAV = [
  { to: "/", label: "Carregar Playlists", icon: ListVideo },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/m3u", label: "Testes de M3U", icon: Radar },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.map((n) => (
        <Link
          key={n.to}
          to={n.to}
          onClick={() => setOpen(false)}
          activeOptions={{ exact: true }}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground"
        >
          <n.icon className="h-4 w-4" /> {n.label}
        </Link>
      ))}
    </nav>
  );
  const brand = (
    <div className="flex items-center gap-2.5 px-2">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Tv2 className="h-5 w-5" /></div>
      <div>
        <div className="text-sm font-bold leading-tight">IPTV ToolPRO</div>
        <div className="text-[11px] text-muted-foreground">Playlists & Diagnóstico</div>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-sidebar-border bg-sidebar p-4 md:flex md:flex-col md:gap-6 md:sticky md:top-0 md:h-screen">
        {brand}
        {nav}
        <div className="mt-auto flex items-center gap-2 rounded-lg bg-sidebar-accent px-3 py-2 text-xs text-muted-foreground">
          <span className="h-2 w-2 animate-pulse rounded-full bg-success" /> Servidor online
        </div>
      </aside>
      <header className="flex items-center justify-between border-b bg-sidebar p-3 md:hidden">
        {brand}
        <button aria-label="Menu" onClick={() => setOpen(!open)} className="rounded-md p-2 hover:bg-sidebar-accent">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>
      {open && <div className="border-b bg-sidebar p-3 md:hidden">{nav}</div>}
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

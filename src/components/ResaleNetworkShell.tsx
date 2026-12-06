import { useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, ShieldCheck, Handshake, Users, ReceiptText, Coins, Link2, BadgePercent, PanelLeftClose, PanelLeftOpen, Menu, X, ArrowLeft, LogOut, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppearanceToggle } from "@/components/AppearanceToggle";
import { RESALE_SECTIONS, resaleSection } from "@/lib/resale-workspace";
import logo from "@/assets/uplist_mark.png.asset.json";
import { SupportWhatsApp } from "@/components/SupportWhatsApp";

const icons = { overview: LayoutDashboard, masters: ShieldCheck, subs: Handshake, accounts: Users, tx: ReceiptText, orders: Coins, invites: Link2, pricing: BadgePercent };
export function ResaleNetworkShell({ children, email, onSignOut }: { children: ReactNode; email: string; onSignOut: () => Promise<void> }) {
  const path = useLocation({ select: (location) => location.pathname });
  const section = resaleSection(path);
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const nav = (mini: boolean) => <nav aria-label="Rede de revenda" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto py-3">
    {!mini && <p className="px-3 pb-3 text-[10px] font-extrabold uppercase text-muted-foreground">Gestão da rede</p>}
    {RESALE_SECTIONS.map((item) => { const Icon = icons[item.id]; return <Button key={item.id} asChild variant="ghost" className={`network-nav-link h-10 shrink-0 ${mini ? "px-0" : "justify-start px-3"}`}><Link to={item.path} activeOptions={{ exact: true }} title={item.label} aria-label={item.label} onClick={() => setOpen(false)}><Icon className="h-4 w-4 shrink-0" />{!mini && <span>{item.label}</span>}</Link></Button>; })}
  </nav>;
  const brand = (mini: boolean) => <Link to="/rede-revenda" className="flex min-w-0 items-center gap-3 py-5" onClick={() => setOpen(false)}><img src={logo.url} alt="UpLIST" className={mini ? "h-9 w-9 object-contain" : "h-12 w-12 object-contain"} />{!mini && <div><strong className="block text-lg font-extrabold">UpLIST</strong><span className="text-xs font-semibold text-primary">Rede de revenda</span></div>}</Link>;
  const footer = (mini: boolean) => <div className="space-y-3 border-t pt-4">
    <SupportWhatsApp variant="menu" />
    <Button asChild variant="ghost" className={`w-full ${mini ? "px-0" : "justify-start"}`}><Link to="/master" title="Voltar ao Painel Owner" aria-label="Voltar ao Painel Owner"><ArrowLeft className="h-4 w-4" />{!mini && "Painel Owner"}</Link></Button>
    {!mini && <div className="px-3"><p className="flex items-center gap-2 text-xs font-bold"><span className="h-1.5 w-1.5 rounded-full bg-success" />Owner</p><p className="mt-1 truncate text-xs text-muted-foreground" title={email}>{email}</p></div>}
    <div className="flex flex-wrap justify-center gap-2"><AppearanceToggle /><Button size="icon" variant="ghost" aria-label="Sair" title="Sair" onClick={async () => { await cache.cancelQueries(); cache.clear(); await onSignOut(); }}><LogOut className="h-4 w-4" /></Button></div>
  </div>;
  return <div className={`network-shell master-refresh min-h-screen text-foreground ${collapsed ? "network-shell-mini" : ""}`}>
    <aside className="network-sidebar hidden md:flex">{brand(collapsed)}{nav(collapsed)}{footer(collapsed)}</aside>
    {open && <div className="fixed inset-0 z-50 md:hidden"><div className="absolute inset-0 bg-scrim backdrop-blur-sm" onClick={() => setOpen(false)} /><aside className="network-sidebar relative flex h-full w-[min(280px,85vw)]"><div className="flex items-center justify-between">{brand(false)}<Button variant="ghost" size="icon" aria-label="Fechar menu" onClick={() => setOpen(false)}><X className="h-4 w-4" /></Button></div>{nav(false)}{footer(false)}</aside></div>}
    <div className="min-w-0">
      <header className="network-topbar flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3"><Button variant="ghost" size="icon" className="hidden md:inline-flex" title={collapsed ? "Expandir menu" : "Recolher menu"} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</Button><Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menu da rede" onClick={() => setOpen(true)}><Menu className="h-4 w-4" /></Button><p className="min-w-0 truncate text-sm"><span className="hidden text-muted-foreground sm:inline">Rede de revenda <span className="px-2">/</span></span><strong>{section.label}</strong></p></div>
        <Button asChild variant="outline" size="sm"><Link to="/clientes"><span className="hidden sm:inline">Abrir </span>UpLIST<ArrowUpRight className="h-4 w-4" /></Link></Button>
      </header>
      <main className="network-main min-w-0">{children}</main>
      <SupportWhatsApp />
    </div>
  </div>;
}
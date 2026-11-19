import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Handshake, Store, Settings } from "lucide-react";

export const OWNER_PATHS = ["/master", "/owner/revendedores", "/owner/apps", "/owner/configuracoes"];
const TABS = [
  { to: "/master", label: "Visão geral e assinantes", icon: LayoutDashboard },
  { to: "/owner/revendedores", label: "Rede de revenda", icon: Handshake },
  { to: "/owner/apps", label: "Ativar Apps", icon: Store },
  { to: "/owner/configuracoes", label: "Configurações", icon: Settings },
] as const;

/** One Owner hub: subscribers, resale network, app store and settings stay in separate tabs. */
export function OwnerTabs() {
  return <nav aria-label="Painel Owner" className="mb-6 grid grid-cols-2 gap-1 rounded-xl border bg-card p-1 lg:grid-cols-4">
    {TABS.map((t) => <Link key={t.to} to={t.to} activeOptions={{ exact: true }} className="flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted data-[status=active]:bg-primary data-[status=active]:text-primary-foreground sm:text-sm">
      <t.icon className="h-4 w-4 shrink-0" /><span className="truncate">{t.label}</span>
    </Link>)}
  </nav>;
}

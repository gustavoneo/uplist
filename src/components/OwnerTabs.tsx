import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Store, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";

export const OWNER_PATHS = ["/master", "/owner/apps", "/owner/configuracoes"];
const TABS = [
  { to: "/master", label: "Visão geral e assinantes", icon: LayoutDashboard },
  { to: "/owner/apps", label: "Ativar Apps", icon: Store },
  { to: "/owner/configuracoes", label: "Configurações", icon: Settings },
] as const;

/** Direct subscribers, app store and general settings; resale has its own workspace. */
export function OwnerTabs() {
  return <nav aria-label="Painel Owner" className="mb-6 grid grid-cols-3 gap-1 border-b pb-4 sm:flex sm:gap-2">
    {TABS.map((t) => <Button key={t.to} asChild variant="ghost" className="h-auto min-w-0 px-2 py-3 text-muted-foreground sm:px-4"><Link to={t.to} activeOptions={{ exact: true }} className="flex-col gap-2 whitespace-normal text-center text-xs data-[status=active]:bg-accent data-[status=active]:text-accent-foreground sm:flex-row sm:text-sm">
      <t.icon className="h-4 w-4 shrink-0" /><span className="min-w-0 max-w-full whitespace-normal break-words">{t.label}</span>
    </Link></Button>)}
  </nav>;
}

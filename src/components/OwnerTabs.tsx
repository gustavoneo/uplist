import { Link, useLocation } from "@tanstack/react-router";
import { LayoutDashboard, Store, Settings, Users, Megaphone, History, ChartNoAxesCombined, CreditCard, Handshake, WalletCards, MessageSquare, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ownerSearchSchema } from "@/lib/owner-navigation";

export const OWNER_PATHS = ["/master", "/owner/apps", "/owner/configuracoes", "/owner/whatsapp"];
const SECTIONS = [
  { section: "overview", label: "Visão geral", icon: LayoutDashboard },
  { section: "subscriptions", label: "Assinaturas", icon: WalletCards },
  { section: "transactions", label: "Histórico de Transações", icon: ReceiptText },
  { section: "accounts", label: "Contas e permissões", icon: Users },
  { section: "usage", label: "Análises de uso", icon: ChartNoAxesCombined },
  { section: "notices", label: "Comunicados", icon: Megaphone },
  { section: "settings", label: "Configurações do app", icon: Settings },
  { section: "audit", label: "Histórico", icon: History },
] as const;
export function OwnerTabs({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const location = useLocation();
  const section = ownerSearchSchema.parse(location.search).section;
  return <nav aria-label="Painel Owner" className="owner-navigation min-h-0 flex-1 space-y-1 overflow-y-auto py-4">
    {!collapsed && <p className="owner-eyebrow px-3 pb-3">Plataforma</p>}
    {SECTIONS.map((item) => <Button key={item.section} asChild variant="ghost" className={`owner-nav-item h-11 w-full ${collapsed ? "justify-center px-0" : "justify-start px-3"}`}><Link to="/master" search={{ section: item.section }} onClick={onNavigate} title={item.label} aria-label={item.label} data-selected={location.pathname === "/master" && section === item.section}><item.icon className="h-4 w-4 shrink-0" />{!collapsed && <span className="truncate">{item.label}</span>}</Link></Button>)}
    {!collapsed && <p className="owner-eyebrow px-3 pb-2 pt-6">Comercial</p>}
    {collapsed && <div className="mx-2 my-3 border-t" />}
    {([{ to: "/owner/whatsapp", label: "Cobranças WhatsApp", icon: MessageSquare }, { to: "/owner/apps", label: "Ativar Apps", icon: Store }, { to: "/owner/configuracoes", label: "Pagamentos e loja", icon: CreditCard }, { to: "/rede-revenda", label: "Rede de revenda", icon: Handshake }] as const).map((item) => <Button key={item.to} asChild variant="ghost" className={`owner-nav-item h-11 w-full ${collapsed ? "justify-center px-0" : "justify-start px-3"}`}><Link to={item.to} title={item.label} aria-label={item.label} onClick={onNavigate} data-selected={location.pathname === item.to}><item.icon className="h-4 w-4 shrink-0" />{!collapsed && <span className="truncate">{item.label}</span>}</Link></Button>)}
  </nav>;
}

import { createFileRoute, Outlet, useLocation, useNavigate, getRouteApi } from "@tanstack/react-router";
import { OwnerResellersPage } from "@/components/OwnerResellersPage";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { resaleSection, RESALE_SECTIONS, resaleHead } from "@/lib/resale-workspace";

export const Route = createFileRoute("/_authenticated/rede-revenda")({ head: () => resaleHead("Área comercial"), component: ResaleArea });
function ResaleArea() {
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  const { master } = useAdministrativeAccess();
  const path = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const section = resaleSection(path);
  if (!master) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">Esta área é exclusiva do Owner.</p></div>;
  return <>{section.id !== "pricing" && <OwnerResellersPage user={user} tab={section.id} setTab={(view) => { const next = RESALE_SECTIONS.find((item) => item.id === view); if (next) void navigate({ to: next.path }); }} />}<Outlet /></>;
}

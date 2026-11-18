import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";

export const Route = createFileRoute("/_authenticated/owner")({ component: OwnerLayout });

function OwnerLayout() {
  const { master } = useAdministrativeAccess();
  if (!master) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">Esta área é exclusiva do Owner.</p></div>;
  return <Outlet />;
}

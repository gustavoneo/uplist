import { createFileRoute, redirect } from "@tanstack/react-router";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { PanelWorkspace } from "@/components/PanelWorkspace";
import { PanelTransferHeading } from "@/components/PanelTransferVisuals";

export const Route = createFileRoute("/_authenticated/migracao")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/troca-servidor", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Migração (M3U) — UpLIST" },
    { name: "description", content: "Transfira listas e clientes para seus painéis conectados." },
    { property: "og:title", content: "Migração (M3U) — UpLIST" },
    { property: "og:description", content: "Escolha sua conexão de destino e revise a transferência de clientes." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Migration,
});
function Migration() {
  const { user } = Route.useRouteContext();
  return <div className="space-y-6"><PanelTransferHeading mode="import" /><PanelWorkspace userId={user.id} mode="import" /></div>;
}

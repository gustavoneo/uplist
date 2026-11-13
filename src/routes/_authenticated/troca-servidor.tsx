import { createFileRoute, redirect } from "@tanstack/react-router";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { PanelWorkspace } from "@/components/PanelWorkspace";
import { PanelTransferHeading } from "@/components/PanelTransferVisuals";
export const Route = createFileRoute("/_authenticated/troca-servidor")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/troca-servidor", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [
    { title: "Troca de Servidor — UpLIST" },
    { name: "description", content: "Troque clientes entre servidores e modalidades disponíveis nos seus painéis." },
    { property: "og:title", content: "Troca de Servidor — UpLIST" },
    { property: "og:description", content: "Selecione clientes, servidor e plano em uma conexão própria." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Change,
});
function Change() {
  const { user } = Route.useRouteContext();
  return <div className="space-y-6"><PanelTransferHeading mode="change" /><PanelWorkspace userId={user.id} mode="change" /></div>;
}

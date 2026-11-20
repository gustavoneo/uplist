import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { History, Settings2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ActivationStorefront } from "@/components/ActivationStore";
import { readActivationStorefront } from "@/lib/activation-store.functions";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { ActivationHistoryDialog } from "@/components/ActivationHistoryDialog";

const options = (userId: string) => queryOptions({ queryKey: ["activation-storefront", userId], queryFn: () => readActivationStorefront() });
export const Route = createFileRoute("/_authenticated/loja-apps")({
  loader: async ({ context }) => {
    const access = await getAdminAccess();
    if (areaAvailable("/loja-apps", access.settings, access.master, access.permissions)) await context.queryClient.ensureQueryData(options(context.user.id));
  },
  head: () => ({ meta: [{ title: "Loja de Apps — UpLIST" }, { name: "description", content: "Aplicativos liberados para ativação na loja UpLIST." }, { property: "og:title", content: "Loja de Apps — UpLIST" }, { property: "og:description", content: "Aplicativos liberados para ativação na loja UpLIST." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const { master, permissions, settings } = useAdministrativeAccess();
  const { user } = Route.useRouteContext();
  if (!areaAvailable("/loja-apps", settings, master, permissions)) return null;
  return <Store userId={user.id} master={master} />;
}
function Store({ userId, master }: { userId: string; master: boolean }) {
  const { data } = useSuspenseQuery(options(userId));
  const [historyOpen, setHistoryOpen] = useState(false);
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">Loja de Apps</h1><p className="mt-1 text-sm text-muted-foreground">Aplicativos disponíveis para ativação</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setHistoryOpen(true)}><History className="h-4 w-4" /> Histórico</Button>{master && <Button asChild variant="outline"><Link to="/owner/apps"><Settings2 className="h-4 w-4" /> Gerenciar apps e custos</Link></Button>}</div></header>
    <ActivationStorefront apps={data} previewAllowed={master} />
    {historyOpen && <ActivationHistoryDialog key={userId} userId={userId} onClose={() => setHistoryOpen(false)} />}
  </div>;
}

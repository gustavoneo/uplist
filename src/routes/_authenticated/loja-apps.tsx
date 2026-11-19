import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActivationStorefront } from "@/components/ActivationStore";
import { activationCatalog } from "@/lib/activation-store";
import { readActivationCatalog } from "@/lib/activation-store.functions";

const options = (userId: string) => queryOptions({ queryKey: ["activation-catalog", userId], queryFn: () => readActivationCatalog() });
export const Route = createFileRoute("/_authenticated/loja-apps")({
  loader: ({ context }) => context.queryClient.ensureQueryData(options(context.user.id)),
  head: () => ({ meta: [{ title: "Loja de Apps — UpLIST" }, { name: "description", content: "Aplicativos liberados para ativação na loja UpLIST." }, { property: "og:title", content: "Loja de Apps — UpLIST" }, { property: "og:description", content: "Aplicativos liberados para ativação na loja UpLIST." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(options(user.id));
  const apps = activationCatalog(data).filter((app) => app.enabled);
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">Loja de Apps</h1><p className="mt-1 text-sm text-muted-foreground">Aplicativos que você ativou para uso</p></div><Button asChild variant="outline"><Link to="/owner/apps"><Settings2 className="h-4 w-4" /> Gerenciar apps e custos</Link></Button></header>
    <ActivationStorefront apps={apps} />
  </div>;
}

import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ActivationStore } from "@/components/ActivationStore";
import { readActivationCatalog } from "@/lib/activation-store.functions";

const options = (userId: string) => queryOptions({ queryKey: ["activation-catalog", userId], queryFn: () => readActivationCatalog() });
export const Route = createFileRoute("/_authenticated/owner/apps")({
  loader: ({ context }) => context.queryClient.ensureQueryData(options(context.user.id)),
  head: () => ({ meta: [{ title: "Ativar Apps — Owner UpLIST" }, { name: "description", content: "Catálogo privado de ativações de aplicativos do Owner UpLIST." }, { property: "og:title", content: "Ativar Apps — Owner UpLIST" }, { property: "og:description", content: "Preparação privada do catálogo e dos preços de ativações UpLIST." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(options(user.id));
  return <ActivationStore preferences={data} />;
}
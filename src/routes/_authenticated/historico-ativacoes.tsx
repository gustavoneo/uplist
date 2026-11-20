import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { readOwnActivationHistory } from "@/lib/activation-history.functions";
import { ActivationHistoryPage } from "@/components/ActivationHistoryPage";
import { useActivationHistoryRemoval } from "@/lib/use-activation-history-removal";

const options = (userId: string) => queryOptions({ queryKey: ["activation-history", userId], queryFn: () => readOwnActivationHistory() });
export const Route = createFileRoute("/_authenticated/historico-ativacoes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(options(context.user.id)),
  head: () => ({ meta: [{ title: "Histórico de ativações — UpLIST" }, { name: "description", content: "Consulte suas ativações de aplicativos e comprovantes UpLIST." }, { property: "og:title", content: "Histórico de ativações — UpLIST" }, { property: "og:description", content: "Histórico individual e comprovantes de ativação de aplicativos UpLIST." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(options(user.id));
  const remove = useActivationHistoryRemoval(user.id);
  return <ActivationHistoryPage key={user.id} entries={data} onRemove={remove} />;
}
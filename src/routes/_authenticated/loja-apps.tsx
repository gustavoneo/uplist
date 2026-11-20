import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { History, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActivationStorefront } from "@/components/ActivationStore";
import { readActivationStorefront } from "@/lib/activation-store.functions";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { readGerenciaConnection } from "@/lib/gerencia-clientes.functions";

const connectionOptions = (userId: string) => queryOptions({ queryKey: ["gerencia-connection", userId], queryFn: () => readGerenciaConnection(), retry: 2, staleTime: 60000 });
const options = (userId: string) => queryOptions({ queryKey: ["activation-storefront", userId], queryFn: () => readActivationStorefront() });
export const Route = createFileRoute("/_authenticated/loja-apps")({
  loader: async ({ context }) => {
    const access = await getAdminAccess();
    if (areaAvailable("/loja-apps", access.settings, access.master, access.permissions)) { await context.queryClient.ensureQueryData(options(context.user.id)); }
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
  const connection = useQuery({ ...connectionOptions(userId), enabled: master });
  const slugs = !master ? data.map((app) => app.slug) : connection.data?.connected && !connection.data.paused ? connection.data.apps.filter((app) => !app.slug.includes("vitalicio")).map((app) => app.slug) : [];
  const reason = connection.isPending ? "Conferindo o fornecedor… aguarde alguns segundos e a compra será liberada." : connection.isError ? "Fornecedor temporariamente indisponível. Feche e tente novamente em instantes." : connection.data?.paused ? "Ativações pausadas no fornecedor." : connection.data?.error ? "Fornecedor temporariamente indisponível. Feche e tente novamente em instantes." : !connection.data?.connected ? "Token do fornecedor não configurado." : "Este app não está liberado no fornecedor no momento.";
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">Loja de Apps</h1><p className="mt-1 text-sm text-muted-foreground">Aplicativos disponíveis para ativação</p></div><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/historico-ativacoes"><History className="h-4 w-4" /> Ativações</Link></Button>{master && <><Button asChild variant="outline"><Link to="/historico-vendas"><History className="h-4 w-4" /> Histórico de vendas</Link></Button><Button asChild variant="outline"><Link to="/owner/apps"><Settings2 className="h-4 w-4" /> Gerenciar apps e custos</Link></Button></>}</div></header>
    {master && <p className="text-sm text-muted-foreground">{connection.isPending ? "Conferindo Gerencia Clientes…" : connection.isError ? "Gerencia Clientes indisponível. Confira o token e a assinatura no fornecedor." : connection.data?.error ? `Gerencia Clientes: ${connection.data.error}` : connection.data?.paused ? "Fornecedor com ativações pausadas." : connection.data?.connected ? "Gerencia Clientes conectado · Ativação anual por MAC exclusiva do Owner" : "Token do Gerencia Clientes não configurado."}</p>}
    <ActivationStorefront apps={data} previewAllowed activationSlugs={slugs} unavailableReason={reason} />
  </div>;
}

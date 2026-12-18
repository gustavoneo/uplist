import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Building2, UserRound } from "lucide-react";
import { getAdminAccess } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivationSaleOrders } from "@/components/ActivationSaleOrders";
import { GerenciaActivationOrders } from "@/components/GerenciaActivationOrders";

export const Route = createFileRoute("/_authenticated/historico-vendas")({
  loader: () => getAdminAccess(),
  head: () => ({ meta: [{ title: "Histórico de vendas — UpLIST" }, { name: "description", content: "Recebimentos e pagamentos de ativações da loja UpLIST." }, { property: "og:title", content: "Histórico de vendas — UpLIST" }, { property: "og:description", content: "Gestão privada de vendas e pagamentos de aplicativos UpLIST." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Page() {
  const access = Route.useLoaderData();
  const { user } = Route.useRouteContext();
  if (!access.master) return <p className="text-muted-foreground">Histórico de vendas exclusivo do Owner.</p>;
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Histórico de vendas</h1><Button asChild variant="outline"><Link to="/loja-apps"><ArrowLeft className="h-4 w-4" />Loja de Apps</Link></Button></header>
    <p className="text-sm text-muted-foreground">Cliente à esquerda, fornecedor à direita: cards separados e ligados pela mesma venda. No celular, o fornecedor aparece logo abaixo, com o vínculo indicado.</p>
    <Tabs defaultValue="sales"><TabsList className="grid h-auto w-full grid-cols-2 sm:w-96"><TabsTrigger value="sales" data-party="customer" className="activation-party activation-party-tab gap-2 whitespace-normal"><UserRound className="h-4 w-4 shrink-0" />Vendas</TabsTrigger><TabsTrigger value="supplier" data-party="supplier" className="activation-party activation-party-tab gap-2 whitespace-normal"><Building2 className="h-4 w-4 shrink-0" />Pagamentos ao fornecedor</TabsTrigger></TabsList>
      <TabsContent value="sales"><ActivationSaleOrders userId={user.id} /></TabsContent>
      <TabsContent value="supplier"><GerenciaActivationOrders userId={user.id} /></TabsContent>
    </Tabs>
  </div>;
}
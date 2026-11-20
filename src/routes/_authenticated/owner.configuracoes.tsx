import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { CheckCircle2, AlertTriangle, CreditCard, Percent, Store, SlidersHorizontal } from "lucide-react";
import { readOwnerSettingsStatus } from "@/lib/owner-settings.functions";
import { creditDiscountPercent, creditPackageCents, RESELLER_PLANS } from "@/lib/reseller";
import { ACTIVATION_RELEASED_SLUGS } from "@/lib/activation-store";
import { GerenciaTokenCard } from "@/components/GerenciaTokenCard";

const options = queryOptions({ queryKey: ["owner-settings-status"], queryFn: () => readOwnerSettingsStatus() });
export const Route = createFileRoute("/_authenticated/owner/configuracoes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  head: () => ({ meta: [{ title: "Configurações — Painel Owner UpLIST" }, { name: "description", content: "Configurações do app, pagamentos Pix e loja do Owner UpLIST." }, { property: "og:title", content: "Configurações — Painel Owner UpLIST" }, { property: "og:description", content: "Pagamentos, preços de créditos e loja de ativações do Owner." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
function Status({ ok, label }: { ok: boolean; label: string }) {
  return <p className={`flex items-center gap-2 text-sm ${ok ? "text-success" : "text-warning"}`}>{ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}{label}: {ok ? "configurado" : "pendente"}</p>;
}
function Card({ title, icon: Icon, children }: { title: string; icon: typeof Store; children: React.ReactNode }) {
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-5"><h2 className="flex items-center gap-2 font-bold"><Icon className="h-5 w-5 text-primary" />{title}</h2>{children}</section>;
}
function Page() {
  const { data } = useSuspenseQuery(options);
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-extrabold">Configurações</h1><p className="mt-1 text-sm text-muted-foreground">Pagamentos, créditos e loja em um só lugar.</p></header>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Mercado Pago (Pix dos Masters)" icon={CreditCard}>
        <Status ok={data.mercadoPagoToken} label="Token de produção" /><Status ok={data.mercadoPagoWebhook} label="Assinatura do webhook" />
        <p className="text-xs text-muted-foreground">Por segurança, as chaves ficam guardadas protegidas e nunca aparecem nesta tela. Para trocar, peça a atualização das chaves no chat.</p>
      </Card>
      <Card title="Créditos para Masters" icon={Percent}>
        <p className="text-sm">Preço base: <b>{money(1500)}</b> por crédito</p>
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{[200, 300, 500, 1000].map((n) => <li key={n} className="rounded-md bg-muted p-2"><b>{n}+</b><br />{creditDiscountPercent(n)}% off<br /><span className="text-xs text-muted-foreground">{money(creditPackageCents(n))}</span></li>)}</ul>
        <p className="text-xs text-muted-foreground">Custo dos planos: {RESELLER_PLANS.map((p) => `${p.label} ${p.credits} crédito${p.credits > 1 ? "s" : ""}`).join(" · ")}</p>
      </Card>
      <Card title="Loja Ativar Apps" icon={Store}>
        <p className="text-sm">{ACTIVATION_RELEASED_SLUGS.length} apps disponíveis para seleção pelo Owner. Compras e ativações desativadas.</p>
        <Link to="/owner/apps" className="text-sm font-semibold text-primary underline">Gerenciar catálogo e preços</Link>
      </Card>
      <GerenciaTokenCard status={data.gerencia} />
      <Card title="Recursos do app e painéis" icon={SlidersHorizontal}>
        <p className="text-sm">Liberar ou bloquear áreas (Troca de DNS, Migração, Painéis…) para todos ou por usuário.</p>
        <Link to="/master" className="text-sm font-semibold text-primary underline">Abrir controle de recursos</Link>
      </Card>
    </div>
  </div>;
}

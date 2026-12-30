import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, AlertTriangle, CreditCard, Percent, Store, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { readOwnerSettingsStatus, saveStorePaymentProvider } from "@/lib/owner-settings.functions";
import { getActivationSaleProviderOrder, type StorePaymentProviderPreference } from "@/lib/activation-sale";
import { CreditPricingEditor } from "@/components/CreditPricingEditor";
import { ACTIVATION_RELEASED_SLUGS } from "@/lib/activation-store";
import { GerenciaTokenCard } from "@/components/GerenciaTokenCard";
import { NtfyCard } from "@/components/NtfyCard";
import { Button } from "@/components/ui/button";

const options = queryOptions({ queryKey: ["owner-settings-status"], queryFn: () => readOwnerSettingsStatus() });
export const Route = createFileRoute("/_authenticated/owner/configuracoes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  head: () => ({ meta: [{ title: "Configurações — Painel Owner UpLIST" }, { name: "description", content: "Configurações do app, pagamentos Pix e loja do Owner UpLIST." }, { property: "og:title", content: "Configurações — Painel Owner UpLIST" }, { property: "og:description", content: "Pagamentos, preços de créditos e loja de ativações do Owner." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});
function Status({ ok, label }: { ok: boolean; label: string }) {
  return <p className={`flex items-center gap-2 text-sm ${ok ? "text-success" : "text-warning"}`}>{ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}{label}: {ok ? "configurado" : "pendente"}</p>;
}
function Card({ title, icon: Icon, children }: { title: string; icon: typeof Store; children: React.ReactNode }) {
  return <section className="min-w-0 space-y-3 self-start rounded-xl border bg-card p-5"><h2 className="flex items-center gap-2 font-bold"><Icon className="h-5 w-5 text-primary" />{title}</h2>{children}</section>;
}
function Page() {
  const { data } = useSuspenseQuery(options);
  const queryClient = useQueryClient();
  const saveProvider = useServerFn(saveStorePaymentProvider);
  const providerMutation = useMutation({
    mutationFn: (provider: StorePaymentProviderPreference) => saveProvider({ data: { provider } }),
    onSuccess: async (_res, provider) => {
      await queryClient.invalidateQueries({ queryKey: ["owner-settings-status"] });
      const label = provider === "fastdepix" ? "FastDePix" : provider === "mercadopago" ? "Mercado Pago" : "Automático";
      toast.success(`Gateway da loja alterado para ${label}.`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar o gateway.");
    },
  });
  const storeGatewayOrder = getActivationSaleProviderOrder({
    mercadopago: data.mercadoPagoToken ? "configured" : undefined,
    fastdepix: data.fastdepixKey ? "configured" : undefined,
    preferred: data.storePaymentProvider,
  });
  const gatewayLabel = (id: "fastdepix" | "mercadopago") => id === "fastdepix" ? "FastDePix" : "Mercado Pago";
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-extrabold">Configurações</h1><p className="mt-1 text-sm text-muted-foreground">Pagamentos, créditos e loja em um só lugar.</p></header>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
      <Card title="FastDePix (Pix das Assinaturas Diretas)" icon={CreditCard}>
        <Status ok={data.fastdepixKey} label="Chave API FastDePix (FASTDEPIX_API_KEY)" />
        <Status ok={data.fastdepixWebhookSecret} label="Segredo de webhook opcional (FASTDEPIX_WEBHOOK_SECRET)" />
        <p className="text-xs text-muted-foreground">Webhook: <code className="break-all">/api/public/fastdepix</code> · toda confirmação é revalidada direto na API do FastDePix.</p>
        <div className="flex flex-wrap gap-4">
          <Link to="/master" search={{ section: "subscriptions" }} className="text-sm font-semibold text-primary underline">Gerenciar assinaturas e planos</Link>
          <Link to="/master" search={{ section: "transactions" }} className="text-sm font-semibold text-primary underline">Histórico de Transações</Link>
        </div>
      </Card>
      <Card title="WhatsApp no cadastro (Evolution API)" icon={SlidersHorizontal}>
        <Status ok={data.evolutionKey} label={`Chave Evolution (instância ${data.evolutionInstance})`} />
        <p className="text-xs text-muted-foreground">Envio de código de 6 dígitos sem alterar o webhook atual da sua Evolution API. Sem a chave configurada, o cadastro usa validação local.</p>
      </Card>
      <Card title="Mercado Pago (Pix dos Masters)" icon={CreditCard}>
        <Status ok={data.mercadoPagoToken} label="Token de produção" /><Status ok={data.mercadoPagoWebhook} label="Assinatura do webhook" />
        <p className="text-xs text-muted-foreground">Por segurança, as chaves ficam guardadas protegidas nas variáveis do servidor e nunca aparecem nesta tela.</p>
      </Card>
      <Card title="Loja Ativar Apps" icon={Store}>
        <p className="text-sm">{ACTIVATION_RELEASED_SLUGS.length} apps disponíveis para seleção pelo Owner.</p>
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Gateway Pix da loja</p>
          <div className="flex flex-wrap gap-2">
            {([
              { id: "auto", label: "Automático" },
              { id: "fastdepix", label: "FastDePix" },
              { id: "mercadopago", label: "Mercado Pago" },
            ] as const).map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                variant={data.storePaymentProvider === opt.id ? "default" : "outline"}
                disabled={providerMutation.isPending}
                onClick={() => providerMutation.mutate(opt.id)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {storeGatewayOrder.length === 0 ? (
              <>Nenhum gateway configurado.</>
            ) : (
              <>
                Primário: <strong>{gatewayLabel(storeGatewayOrder[0]!)}</strong>
                {storeGatewayOrder[1] ? (
                  <>
                    {" "}· Contingência automática: <strong>{gatewayLabel(storeGatewayOrder[1])}</strong>
                  </>
                ) : (
                  <> · Contingência: configure o segundo gateway</>
                )}
              </>
            )}
            . Se o gateway primário falhar ao gerar o Pix, o segundo assume automaticamente.
          </p>
        </div>
        <Link to="/owner/apps" className="text-sm font-semibold text-primary underline">Gerenciar catálogo e preços</Link>
      </Card>
      <NtfyCard initialState={data.ntfyState} />
      <Card title="Recursos do app e painéis" icon={SlidersHorizontal}>
        <p className="text-sm">Liberar ou bloquear áreas (Troca de DNS, Migração, Painéis…) para todos ou por usuário.</p>
        <Link to="/master" search={{ section: "settings" }} className="text-sm font-semibold text-primary underline">Abrir controle de recursos</Link>
      </Card>
      </div>
      <div className="min-w-0 space-y-4">
      <Card title="Créditos para Masters" icon={Percent}>
        <CreditPricingEditor pricing={data.creditPricing} />
      </Card>
      <GerenciaTokenCard status={data.gerencia} />
      </div>
    </div>
  </div>;
}

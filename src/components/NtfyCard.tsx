import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_NTFY_SERVER,
  DEFAULT_NTFY_TOPIC,
  NTFY_EVENT_LABELS,
  type NtfyEventKey,
  type NtfyEventsConfig,
  type NtfySettingsPublicState,
} from "@/lib/ntfy";
import { saveNtfySettings, testNtfy } from "@/lib/owner-settings.functions";

const EVENT_KEYS: NtfyEventKey[] = [
  "paymentApproved",
  "appActivation",
  "newSignup",
  "manualRenewal",
  "paymentError",
];

function fmtDateTimeBrt(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(ts));
}

export function NtfyCard({ initialState }: { initialState: NtfySettingsPublicState }) {
  const saveFn = useServerFn(saveNtfySettings);
  const testFn = useServerFn(testNtfy);
  const queryClient = useQueryClient();

  const [state, setState] = useState<NtfySettingsPublicState>(initialState);
  const [enabled, setEnabled] = useState(initialState.enabled);
  const [serverUrl, setServerUrl] = useState(initialState.serverUrl || DEFAULT_NTFY_SERVER);
  const [topic, setTopic] = useState(initialState.topic || DEFAULT_NTFY_TOPIC);
  const [events, setEvents] = useState<NtfyEventsConfig>(initialState.events);
  const [tokenInput, setTokenInput] = useState("");
  const [clearToken, setClearToken] = useState(false);

  const syncFromState = (next: NtfySettingsPublicState) => {
    setState(next);
    setEnabled(next.enabled);
    setServerUrl(next.serverUrl);
    setTopic(next.topic);
    setEvents(next.events);
    setTokenInput("");
    setClearToken(false);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          enabled,
          serverUrl,
          topic,
          events,
          ...(clearToken
            ? { clearToken: true }
            : tokenInput.trim().length > 0
              ? { token: tokenInput.trim() }
              : {}),
        },
      }),
    onSuccess: async (next) => {
      syncFromState(next);
      await queryClient.invalidateQueries({ queryKey: ["owner-settings-status"] });
      toast.success("Configurações do ntfy salvas.");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar as configurações do ntfy.");
    },
  });

  const testMutation = useMutation({
    mutationFn: () => testFn(),
    onSuccess: async (res) => {
      setState(res.state);
      await queryClient.invalidateQueries({ queryKey: ["owner-settings-status"] });
      if (res.ok) {
        toast.success(`Notificação de teste enviada para ${res.topic}.`);
      } else {
        toast.error(res.error || "O ntfy não confirmou o envio.");
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar notificação de teste.");
    },
  });

  const busy = saveMutation.isPending || testMutation.isPending;

  return (
    <section className="min-w-0 space-y-4 self-start rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold">
            <Bell className="h-5 w-5 text-primary" />
            Notificações push (ntfy)
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Alertas em tempo real no tópico{" "}
            <code className="break-all font-mono">{state.serverUrl}/{state.topic}</code>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="ntfy-enabled" className="text-xs font-medium">
            {enabled ? "Ativado" : "Desativado"}
          </label>
          <Switch
            id="ntfy-enabled"
            aria-label="Ativar notificações ntfy"
            disabled={busy}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) saveMutation.mutate();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="ntfy-server-url" className="text-xs font-medium">
              Servidor ntfy
            </label>
            <Input
              id="ntfy-server-url"
              type="url"
              required
              disabled={busy}
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder={DEFAULT_NTFY_SERVER}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ntfy-topic" className="text-xs font-medium">
              Tópico
            </label>
            <Input
              id="ntfy-topic"
              type="text"
              required
              disabled={busy}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={DEFAULT_NTFY_TOPIC}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ntfy-token" className="text-xs font-medium">
            Token de autenticação (opcional, apenas para servidor privado)
          </label>
          <div className="flex gap-2">
            <Input
              id="ntfy-token"
              type="password"
              autoComplete="new-password"
              disabled={busy || clearToken}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={
                state.hasToken
                  ? `Token salvo (${state.tokenHint ?? "protegido"}) — digite para trocar`
                  : "Deixe em branco para tópico público"
              }
            />
            {state.hasToken && state.tokenSource === "painel" && (
              <Button
                type="button"
                variant={clearToken ? "destructive" : "outline"}
                size="icon"
                title={clearToken ? "Cancelar remoção do token" : "Remover token salvo"}
                aria-label={clearToken ? "Cancelar remoção do token" : "Remover token salvo"}
                disabled={busy}
                onClick={() => {
                  setClearToken((prev) => !prev);
                  setTokenInput("");
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
          {clearToken && (
            <p className="text-xs text-destructive">
              O token salvo será removido ao clicar em Salvar configurações.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            O token é criptografado e salvo somente no servidor; nunca é exibido no navegador.
          </p>
        </div>

        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Eventos que disparam notificação
          </p>
          <div className="space-y-2.5">
            {EVENT_KEYS.map((key) => {
              const meta = NTFY_EVENT_LABELS[key];
              return (
                <div key={key} className="flex items-start justify-between gap-3">
                  <label htmlFor={`ntfy-event-${key}`} className="min-w-0 cursor-pointer">
                    <span className="block text-sm font-medium">{meta.title}</span>
                    <span className="block text-xs text-muted-foreground">{meta.description}</span>
                  </label>
                  <Switch
                    id={`ntfy-event-${key}`}
                    disabled={busy}
                    checked={events[key]}
                    onCheckedChange={(checked) =>
                      setEvents((prev) => ({ ...prev, [key]: checked }))
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button type="submit" size="sm" disabled={busy}>
            {saveMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Salvar configurações
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => testMutation.mutate()}
          >
            {testMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Enviar notificação de teste
          </Button>
        </div>
      </form>

      <div className="rounded-lg border bg-muted/30 p-3 text-xs">
        <p className="font-semibold text-foreground">Última tentativa de envio</p>
        {state.lastStatus ? (
          <div className="mt-1 flex items-start gap-2">
            {state.lastStatus.ok ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className={state.lastStatus.ok ? "text-success" : "text-destructive"}>
                {state.lastStatus.ok ? "Sucesso" : `Erro: ${state.lastStatus.error ?? "falha no envio"}`}
              </p>
              <p className="text-muted-foreground">
                {fmtDateTimeBrt(state.lastStatus.at)} · {state.lastStatus.title || "Notificação UpLIST"}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-1 text-muted-foreground">Nenhuma tentativa registrada ainda.</p>
        )}
      </div>
    </section>
  );
}

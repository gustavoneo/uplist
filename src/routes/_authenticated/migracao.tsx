import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { X3ImportMigration } from "@/components/X3ImportMigration";
import { x3, X3_TOKEN_KEY } from "@/lib/x3";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";
import { ProgestorMigration } from "@/components/ProgestorMigration";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getPanelConnection } from "@/lib/panels.functions";
import { panelCanConnect } from "@/lib/panels";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/migracao")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/migracao", access.settings, access.master, access.permissions))
      throw redirect({ to: "/" });
    return {
      progestor: areaAvailable("/paineis", access.settings, access.master, access.permissions),
    };
  },
  head: () => ({
    meta: [
      { title: "Migração entre painéis | UpLIST" },
      {
        name: "description",
        content: "Traga clientes de outros servidores para o X3 ou ProGestor.",
      },
      { property: "og:title", content: "Migração entre painéis — UpLIST" },
      {
        property: "og:description",
        content: "Importe listas antigas e migre para o painel escolhido.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Migracao,
});

function Migracao() {
  const { progestor } = Route.useRouteContext();
  const [panel, setPanel] = useState<"x3" | "progestor">("x3");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black">Migração</h1>
        <p className="text-sm text-muted-foreground">
          Escolha o painel de destino. Créditos só são gastos ao confirmar.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={panel === "x3" ? "secondary" : "outline"} onClick={() => setPanel("x3")}>
          Painel X3
        </Button>
        {progestor && (
          <Button
            variant={panel === "progestor" ? "secondary" : "outline"}
            onClick={() => setPanel("progestor")}
          >
            Servidores conectados
          </Button>
        )}
      </div>
      {panel === "progestor" && progestor ? <ConnectedMigration /> : <X3Migration />}
    </div>
  );
}

function ConnectedMigration() {
  const { user } = Route.useRouteContext();
  const connections = useSuspenseQuery(
    queryOptions({ queryKey: ["panel-connection", user.id], queryFn: () => getPanelConnection() }),
  );
  const [id, setId] = useState("");
  const available = connections.data.filter((s) => s.connected_at && panelCanConnect(s));
  const selected = available.find((s) => s.id === id);
  return (
    <div className="space-y-4">
      <Select value={id} onValueChange={setId}>
        <SelectTrigger className="max-w-xl" aria-label="Servidor de destino">
          <SelectValue placeholder="Escolha o servidor de destino" />
        </SelectTrigger>
        <SelectContent>
          {available.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name} · ProGestor
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!available.length && (
        <p className="text-sm text-muted-foreground">
          Nenhum servidor com migração disponível está conectado.
        </p>
      )}
      {selected && <ProgestorMigration key={selected.id} connectionId={selected.id} />}
    </div>
  );
}

function X3Migration() {
  const [token, setToken, ready] = useCloudStore<string>(X3_TOKEN_KEY, "");
  const [draft, setDraft] = useState("");
  const [connecting, setConnecting] = useState(false);
  const connect = async () => {
    setConnecting(true);
    try {
      await x3.me(draft.trim());
      setToken(draft.trim());
      toast.success("Token do X3 conectado");
    } catch {
      toast.error("Token inválido ou conexão indisponível.");
    } finally {
      setConnecting(false);
    }
  };
  const [urls, setUrls] = useState("");
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Cole as listas antigas (uma por linha), escolha servidor e plano.
      </p>
      <form
        className="flex max-w-2xl flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <Input
          aria-label="Seu token de acesso do X3"
          type="password"
          autoComplete="off"
          placeholder="Seu token de acesso do X3"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={!ready || connecting}
        />
        <Button type="submit" disabled={!ready || connecting || !draft.trim()}>
          {connecting ? "Conectando…" : token ? "Alterar token" : "Conectar token"}
        </Button>
      </form>
      {token && (
        <div className="max-w-2xl space-y-3 rounded-xl border bg-card p-4">
          <textarea
            className="min-h-32 w-full rounded-md border bg-background p-3 font-mono text-xs"
            placeholder="http://servidor/get.php?username=...&password=..."
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
          />
          <X3ImportMigration
            token={token}
            urls={urls}
            onDone={(m3u, srv, u) =>
              setDone((d) => [...d, `${u} → ${srv}${m3u ? ` · ${m3u}` : ""}`])
            }
          />
          {done.map((d) => (
            <div key={d} className="break-all font-mono text-xs text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

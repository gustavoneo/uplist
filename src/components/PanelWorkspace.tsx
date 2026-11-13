import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPanelConnection } from "@/lib/panels.functions";
import { panelCanConnect, panelCanTrySigma, PANEL_CATALOG } from "@/lib/panels";
import { usePanelSessions } from "@/components/PanelSessions";
import { SigmaMigration } from "@/components/SigmaMigration";
import { ProgestorMigration } from "@/components/ProgestorMigration";
import { PanelServerChange } from "@/components/PanelServerChange";

export function PanelWorkspace({ userId, mode, initialUrl, onMigrated }: {
  userId: string; mode: "import" | "change"; initialUrl?: string;
  onMigrated?: (url: string, name: string) => void;
}) {
  const query = useSuspenseQuery(queryOptions({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() }));
  const { sessions } = usePanelSessions();
  const [id, setId] = useState("");
  const selected = query.data.find((server) => server.id === id);
  const session = selected ? sessions[selected.id] : undefined;
  return <div className="space-y-4">
    <Select value={id} onValueChange={setId}>
      <SelectTrigger className="max-w-xl" aria-label="Painel / servidor"><SelectValue placeholder="Escolha o painel / servidor" /></SelectTrigger>
      <SelectContent>{query.data.map((server) => <SelectItem key={server.id} value={server.id}>{server.name} · {PANEL_CATALOG.find((engine) => engine.id === server.engine)?.name}</SelectItem>)}</SelectContent>
    </Select>
    {!query.data.length && <p className="text-sm text-muted-foreground">Nenhum servidor cadastrado.</p>}
    {selected && <>
      {panelCanTrySigma(selected) && session ? mode === "change"
        ? <PanelServerChange key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrl } : {})} {...(onMigrated ? { onMigrated } : {})} />
        : <SigmaMigration key={selected.id} connectionId={selected.id} session={session} {...(initialUrl ? { initialUrls: initialUrl } : {})} />
        : panelCanConnect(selected) && selected.connected_at && mode === "import"
          ? <ProgestorMigration key={selected.id} connectionId={selected.id} />
          : <p className="text-sm text-muted-foreground">{mode === "change" && selected.engine !== "sigma" ? "Troca interna indisponível neste painel; destinos e modalidades ainda não foram validados." : panelCanTrySigma(selected) || panelCanConnect(selected) ? "Conecte este servidor em Painéis com usuário e senha." : "As ações deste tipo de painel ainda não foram validadas."}</p>}
    </>}
    <Button variant="outline" asChild><Link to="/paineis">Gerenciar conexões</Link></Button>
  </div>;
}
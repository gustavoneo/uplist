import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { prepareSigmaMigration } from "@/lib/panels.functions";
import { sigmaMigration, sigmaServerChange, readSigmaMigratedPlaylist, syncSigmaMigrationContact, type SigmaSession } from "@/lib/sigma-browser";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { migrationContact } from "@/lib/migration-contact";
import type { X3Item, X3Server, X3MigrationItem } from "@/lib/x3";
import { MigrationTVSend, type MigratedPlaylist } from "@/components/MigrationTVSend";
import { playlistIdentity } from "@/lib/migration-targets";
import { assertPlaylistUserAbsent } from "@/lib/playlist-migration";
import { migrationPlaylistName } from "@/lib/migration-name";
import { ArrowRight, FileCheck2, ShieldCheck } from "lucide-react";
import { TransferActivity, TransferSectionTitle, TransferSteps } from "@/components/PanelTransferVisuals";
import { useTransferScroll } from "@/hooks/use-transfer-scroll";

export function SigmaMigration({ connectionId, connectionName = "", session, initialUrls = "", playlistOnly = false, onMigrated }: { connectionId: string; connectionName?: string; session: SigmaSession; initialUrls?: string; playlistOnly?: boolean; onMigrated?: (url: string, name: string) => void }) {
  const preflight = useServerFn(prepareSigmaMigration);
  const [clients, , clientsReady] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [contactResults, setContactResults] = useState<string[]>([]);
  const [urls, setUrls] = useState(initialUrls);
  const [batch, setBatch] = useState("");
  const [items, setItems] = useState<X3MigrationItem[]>([]);
  const [servers, setServers] = useState<X3Server[]>([]);
  const [packages, setPackages] = useState<X3Item[]>([]);
  const [serverId, setServerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [newUrl, setNewUrl] = useState<string | null>(null);
  const [migrated, setMigrated] = useState<MigratedPlaylist[]>([]);
  const lock = useRef(false);
  const flow = useTransferScroll();
  const authorize = async () => (await preflight({ data: { connectionId } })).origin;
  const checkDestination = async () => {
    if (!playlistOnly) return;
    const origin = await authorize();
    await assertPlaylistUserAbsent(initialUrls, async (page, username) => {
      const result = await sigmaServerChange.customers(origin, session.token, page, username, "");
      return { customers: result.customers, pages: result.lastPage };
    });
  };
  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir."); }
    finally { lock.current = false; setBusy(false); }
  };
  const total = items.filter((item) => picked.includes(item.id)).reduce((sum, item) => sum + Number(item.credits), 0);
  const costKnown = items.filter((item) => picked.includes(item.id)).every((item) => item.credits.trim() && Number.isFinite(Number(item.credits)) && Number(item.credits) >= 0);
  return <section ref={flow.ref} className="transfer-form space-y-5">
    <TransferSteps labels={["Listas M3U", "Destino e plano", "Confirmação"]} active={review || submitted ? 2 : batch ? 1 : 0} complete={completed} />
    <TransferSectionTitle number="01">Listas M3U de origem</TransferSectionTitle>
    <Textarea aria-label="Listas de origem" placeholder="Cole o link M3U do cliente, um por linha" value={urls} readOnly={playlistOnly} disabled={busy || !!batch}
      onChange={(e) => setUrls(e.target.value)} />
    {!batch && <Button data-transfer-target="verify" disabled={busy || !urls.trim()} onClick={() => void run(async () => {
      await checkDestination();
      const destinations = await sigmaMigration.servers(await authorize(), session.token);
      setServers(destinations);
      if (!destinations.length) throw new Error("O painel não disponibilizou servidores de destino.");
      const created = await sigmaMigration.create(await authorize(), session.token, urls);
      setBatch(created.batchId);
      const rows = created.items.length ? created.items : await sigmaMigration.list(await authorize(), session.token, created.batchId);
      setItems(rows); setPicked(rows.map((item) => item.id));
      flow.advance("destination");
    })}><FileCheck2 className="size-4" />{busy ? "Verificando…" : "Verificar listas"}</Button>}
    {batch && <>
      <p className="text-xs text-muted-foreground">Lote {batch}</p>
      {!items.length && <Button variant="outline" disabled={busy || submitted} onClick={() => void run(async () => {
        const rows = await sigmaMigration.list(await authorize(), session.token, batch);
        setItems(rows); setPicked(rows.map((item) => item.id));
      })}>Atualizar lote</Button>}
      {items.map((item) => <label key={item.id} className="transfer-customer flex min-w-0 items-center gap-3 text-sm">
        <Checkbox disabled={busy || submitted} checked={picked.includes(item.id)} onCheckedChange={(checked) => {
          setPicked((previous) => checked ? [...previous, item.id] : previous.filter((id) => id !== item.id)); setReview(false);
        }} />
        <span className="min-w-0 break-words">{item.username} · {item.expiry || "—"} · {item.credits || "Custo não informado"} créditos · {item.status}</span>
      </label>)}
      <div data-transfer-target="destination"><TransferSectionTitle number="02" detail={`${picked.length} cliente(s)`}>Servidor e plano de destino</TransferSectionTitle></div>
      <div className="grid gap-3 sm:grid-cols-2"><Select value={serverId} disabled={busy || submitted} onValueChange={(id) => {
        setServerId(id); setPackageId(""); setPackages([]); setReview(false);
        void run(async () => {
          const destination = servers.find((server) => server.id === id);
          setPackages(destination?.packages.length ? destination.packages : await sigmaMigration.packages(await authorize(), session.token, id));
          flow.advance("plan");
        });
      }}><SelectTrigger aria-label="Servidor Sigma de destino"><SelectValue placeholder="Servidor de destino" /></SelectTrigger>
        <SelectContent>{servers.map((server) => <SelectItem key={server.id} value={server.id}>{server.name}</SelectItem>)}</SelectContent>
      </Select>
      <div data-transfer-target="plan"><Select value={packageId} disabled={busy || submitted || !packages.length} onValueChange={(id) => { setPackageId(id); setReview(false); flow.advance("action"); }}>
        <SelectTrigger aria-label="Plano Sigma"><SelectValue placeholder="Plano" /></SelectTrigger>
        <SelectContent>{packages.map((plan) => <SelectItem key={plan.id} value={plan.id}>{plan.name}</SelectItem>)}</SelectContent>
      </Select></div>
      </div>
      {!submitted && <div data-transfer-target="action" className="transfer-action-bar"><div><p className="text-xs text-muted-foreground">Créditos estimados</p><b className="text-2xl tabular-nums">{costKnown ? total.toFixed(2) : "—"}</b></div><Button disabled={busy || !serverId || !packageId || !picked.length || !costKnown} onClick={() => { setReview(true); flow.advance("review"); }}>Revisar migração<ArrowRight className="size-4" /></Button></div>}
      {review && !submitted && <div data-transfer-target="review" className="transfer-review space-y-4">
        <h3 className="flex items-center gap-2 font-bold tracking-normal"><ShieldCheck className="size-5 text-warning" />Confirmar migração</h3>
        <p className="text-sm">{picked.length} cliente(s) → {servers.find((server) => server.id === serverId)?.name} · {packages.find((plan) => plan.id === packageId)?.name} · {total.toFixed(2)} créditos estimados.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={busy || !clientsReady} onClick={() => void run(async () => {
            await checkDestination();
            const origin = await authorize();
            setSubmitted(true); setReview(false);
            try {
              const result = await sigmaMigration.approve(origin, session.token, { batchId: batch, serverId, packageId, ids: picked });
              setCompleted(true); setNewUrl(result.url);
              const originUrls = urls.trim().split(/\r?\n/);
              const outputs: MigratedPlaylist[] = [];
              for (const item of items.filter((row) => picked.includes(row.id))) {
                const oldMatches = originUrls.filter((url) => playlistIdentity(url)?.username === item.username);
                const oldUrl = oldMatches.length === 1 ? oldMatches[0] : undefined;
                if (!oldUrl) continue;
                const name = migrationPlaylistName(connectionName, servers, serverId);
                let url: string | null = null;
                try {
                  url = await readSigmaMigratedPlaylist(await authorize(), session.token, item.username, serverId, result.reply);
                } catch { /* readback failure never replays approval */ }
                const contact = migrationContact(clients, oldUrl);
                if (contact && (contact.name || contact.whatsapp)) {
                  try {
                    await syncSigmaMigrationContact(await authorize(), session.token, item.username, serverId, contact, authorize);
                    setContactResults((all) => [...all, `${item.username}: nome e telefone confirmados no destino.`]);
                  } catch (error) {
                    setContactResults((all) => [...all, `${item.username}: migração aceita, mas o contato não foi confirmado. ${error instanceof Error ? error.message : "Confira no painel."}`]);
                  }
                } else setContactResults((all) => [...all, `${item.username}: não foi possível identificar um cadastro único com nome e telefone; contato preservado no UpLIST.`]);
                outputs.push({ oldUrl, name, label: item.username, ...(url ? { url } : {}) });
              }
              setMigrated(outputs);
              if (playlistOnly && onMigrated) {
                const output = outputs.find((row) => row.oldUrl === initialUrls.trim() && row.url);
                if (output?.url) onMigrated(output.url, output.name);
                else setError("A migração foi concluída, mas o painel não retornou a nova lista. A playlist atual não foi substituída.");
              }
            } catch { throw new Error("A confirmação pode ter sido recebida pelo painel. Confira este lote no Sigma antes de qualquer nova tentativa; não reenviamos a migração."); }
          })}>Confirmar e migrar</Button>
          <Button variant="outline" disabled={busy} onClick={() => setReview(false)}>Cancelar</Button>
        </div>
      </div>}
      {completed && <TransferActivity success>Aprovação aceita pelo Sigma. Confira os clientes no painel.</TransferActivity>}
      {contactResults.map((message) => <p key={message} role="status" className="text-sm text-muted-foreground">{message}</p>)}
      {newUrl && <div className="space-y-2"><p className="break-all text-xs">{newUrl}</p><Button variant="outline" onClick={() => void run(() => navigator.clipboard.writeText(newUrl))}>Copiar nova lista</Button></div>}
      {!playlistOnly && onMigrated && migrated.filter((row) => row.url).map((row) => <Button key={row.oldUrl} type="button" variant="outline" onClick={() => { if (row.url) onMigrated(row.url, row.name); }}>Usar nova lista · {row.label}</Button>)}
      {completed && !(playlistOnly && onMigrated) && (migrated.length ? <MigrationTVSend playlists={migrated} /> : <p className="text-sm text-muted-foreground">Não foi possível relacionar os clientes migrados às listas de origem; nenhum envio ao app foi feito.</p>)}
    </>}
    {busy && <TransferActivity>{submitted ? "Migrando clientes…" : "Verificando listas e destinos…"}</TransferActivity>}
    {error && <p role="alert" className="transfer-arrive rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
  </section>;
}
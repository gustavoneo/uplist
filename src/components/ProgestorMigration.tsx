import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkPanelMigration, getPanelCustomers, importPanelMigration } from "@/lib/panels.functions";
import { MigrationTVSend, type MigratedPlaylist } from "@/components/MigrationTVSend";
import type { PanelMigrationCheck } from "@/lib/panels";
import { assertPlaylistUserAbsent } from "@/lib/playlist-migration";
import { FileCheck2, ShieldCheck } from "lucide-react";
import { TransferActivity, TransferSectionTitle, TransferSteps } from "@/components/PanelTransferVisuals";
import { useTransferScroll } from "@/hooks/use-transfer-scroll";

export function ProgestorMigration({ connectionId, connectionName = "", initialUrls = "", playlistOnly = false, onMigrated }: { connectionId: string; connectionName?: string; initialUrls?: string; playlistOnly?: boolean; onMigrated?: (url: string, name: string) => void }) {
  const check = useServerFn(checkPanelMigration);
  const importLine = useServerFn(importPanelMigration);
  const readCustomers = useServerFn(getPanelCustomers);
  const [migrated, setMigrated] = useState<MigratedPlaylist[]>([]);
  const [url, setUrl] = useState(initialUrls.split(/\r?\n/)[0] ?? "");
  const [remaining, setRemaining] = useState(initialUrls.split(/\r?\n/).slice(1).filter(Boolean));
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const flow = useTransferScroll();
  const [preview, setPreview] = useState<PanelMigrationCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState("");
  const checkDestination = async () => {
    if (!playlistOnly) return;
    await assertPlaylistUserAbsent(initialUrls, (page, search) => readCustomers({ data: { connectionId, page, search } }));
  };
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Falha na migração.";
      setError(message); toast.error(message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  return (
    <div ref={flow.ref} className="transfer-form space-y-5">
      <TransferSteps labels={["Lista M3U", "Verificação", "Confirmação"]} active={preview ? 2 : busy ? 1 : 0} complete={!!done.length && !url} />
      <TransferSectionTitle number="01">Lista M3U de origem</TransferSectionTitle>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          setPreview(null);
          void run(async () => {
            await checkDestination();
            setPreview(await check({ data: { connectionId, url: url.trim() } }));
            flow.advance("review");
          });
        }}
      >
        <Input
          aria-label="Lista antiga"
          placeholder="http://servidor/get.php?username=...&password=..."
          value={url}
          readOnly={playlistOnly}
          onChange={(e) => {
            setUrl(e.target.value);
            setPreview(null);
          }}
          disabled={busy}
        />
        <Button data-transfer-target="verify" type="submit" disabled={busy || uncertain || !url.trim()}>
          <FileCheck2 className="size-4" />
          {busy && !preview ? "Verificando…" : "Verificar"}
        </Button>
      </form>
      {preview && (
        <div data-transfer-target="review" className="transfer-review space-y-4 text-sm">
          <h3 className="flex items-center gap-2 font-bold tracking-normal"><ShieldCheck className="size-5 text-warning" />Confirmar migração</h3>
          <p>
            Linha <b>{preview.user}</b> · origem <b>{preview.origin}</b> · {preview.screens} telas ·{" "}
            {preview.days} dias
          </p>
          <p className="border-y py-3">
            Custo: <b className="text-xl tabular-nums">{preview.cost} créditos</b>
          </p>
          <Button
            disabled={busy || uncertain}
            onClick={() =>
              void run(async () => {
                await checkDestination();
                setUncertain(true);
                const oldUrl = url.trim();
                const r = await importLine({ data: { connectionId, url: oldUrl } });
                toast.success(`Criado: ${r.user}`);
                let newUrl: string | undefined = r.url;
                try {
                  for (let attempt = 0; attempt < 4 && !newUrl; attempt++) {
                    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500));
                    const found = (await readCustomers({ data: { connectionId, page: 1, search: r.user } })).customers.filter((row) => row.id === r.id && row.username === r.user && row.url);
                    newUrl = found.length === 1 ? found[0]?.url : undefined;
                  }
                } catch { /* readback failure never replays the import */ }
                setMigrated((all) => [...all.filter((row) => row.oldUrl !== oldUrl), { oldUrl, name: connectionName, label: r.user, ...(newUrl ? { url: newUrl } : {}) }]);
                setDone((d) => [`${r.user} · custo ${r.cost} · saldo ${r.balance}`, ...d]);
                setPreview(null);
                setUrl(remaining[0] ?? ""); setRemaining((all) => all.slice(1)); setUncertain(false);
                if (playlistOnly && onMigrated) {
                  if (newUrl) onMigrated(newUrl, connectionName);
                  else setError("A migração foi concluída, mas o painel não retornou a nova lista. A playlist atual não foi substituída.");
                }
              })
            }
          >
            {busy ? "Migrando…" : "Confirmar migração"}
          </Button>
        </div>
      )}
      {uncertain && <p role="alert" className="text-sm text-destructive">Confira o resultado no painel antes de tentar novamente. A migração não será reenviada.</p>}
      {busy && <TransferActivity>{preview ? "Migrando cliente…" : "Verificando lista…"}</TransferActivity>}
      {error && <p role="alert" className="transfer-arrive rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
      {!!remaining.length && <p className="text-sm text-muted-foreground">{remaining.length} cliente(s) aguardando verificação.</p>}
      {!!migrated.length && !(playlistOnly && onMigrated) && <MigrationTVSend playlists={migrated} />}
      {!playlistOnly && onMigrated && migrated.filter((row) => row.url).map((row) => <Button key={row.oldUrl} type="button" variant="outline" onClick={() => { if (row.url) onMigrated(row.url, row.name); }}>Usar nova lista · {row.label}</Button>)}
      {done.map((d) => (
        <TransferActivity key={d} success>{d}</TransferActivity>
      ))}
      {!!done.length && <p role="status" className="text-sm text-muted-foreground">O ProGestor ainda não oferece atualização de nome e telefone confirmada nesta integração. Confira esses dados no painel de destino; o cadastro no UpLIST foi preservado.</p>}
    </div>
  );
}

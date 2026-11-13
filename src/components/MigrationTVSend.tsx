import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { matchingDevices } from "@/lib/migration-targets";
import { sendPlaylistTo } from "@/lib/device-session";
import { findApp } from "@/lib/app-catalog";
import { getDriver } from "@/lib/portal-drivers";

export type MigratedPlaylist = { oldUrl: string; url?: string; name: string; label?: string };
const validUrl = (value: string) => { try { return /^https?:$/.test(new URL(value).protocol); } catch { return false; } };
export function MigrationTVSend({ playlists }: { playlists: MigratedPlaylist[] }) {
  const [clients, setClients, ready] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});
  const lock = useRef(false);
  const linkFor = (playlist: MigratedPlaylist) => (playlist.url || links[playlist.oldUrl] || "").trim();
  const targets = playlists.flatMap((playlist) => matchingDevices(clients, playlist.oldUrl).filter((client) => getDriver(client.appId)).map((client) => ({ client, playlist, key: `${playlist.oldUrl}:${client.id}` })));
  if (!playlists.length) return null;
  return <section className="space-y-3 border-t pt-4">
    <h3 className="font-semibold">Enviar a nova lista ao app do cliente</h3>
    {playlists.filter((playlist) => !playlist.url).map((playlist) => <label key={playlist.oldUrl} className="block space-y-1 text-sm">
      <span>Nova lista de {playlist.label || "cliente migrado"} (o painel não a devolveu automaticamente)</span>
      <Input aria-label={`Nova lista de ${playlist.label || "cliente migrado"}`} placeholder="Cole o novo link M3U" value={links[playlist.oldUrl] ?? ""} disabled={busy} onChange={(e) => setLinks((all) => ({ ...all, [playlist.oldUrl]: e.target.value }))} />
    </label>)}
    {!ready && <p className="text-sm text-muted-foreground">Carregando aparelhos…</p>}
    {ready && !targets.length && <p className="text-sm text-muted-foreground">Nenhum cliente cadastrado no UpLIST usa a lista antiga; cadastre o aparelho em Clientes para enviar.</p>}
    {targets.map(({ client, playlist, key }) => <div key={key} className="space-y-1">
      <label className="flex items-center gap-2 text-sm"><Checkbox disabled={busy || !!results[key] || !validUrl(linkFor(playlist))} checked={selected.includes(key)} onCheckedChange={(checked) => setSelected((all) => checked ? [...all, key] : all.filter((id) => id !== key))} />{client.name} · {findApp(client.appId)?.name ?? client.appId} · {client.mac} → {playlist.name}</label>
      {results[key] && <p role="status" className="text-sm text-muted-foreground">{results[key]}</p>}
    </div>)}
    {!!targets.length && <Button disabled={busy || !ready || !selected.length} onClick={() => {
      if (lock.current) return;
      lock.current = true; setBusy(true);
      void (async () => {
        for (const { client, playlist, key } of targets.filter((target) => selected.includes(target.key) && validUrl(linkFor(target.playlist)))) {
          setResults((all) => ({ ...all, [key]: "Envio solicitado…" }));
          try {
            const updated = await sendPlaylistTo(client, { id: "", name: playlist.name, url: linkFor(playlist), status: "active" });
            const saved = await setClients((all) => all.map((item) => item.id === client.id ? { ...item, playlists: updated } : item));
            setResults((all) => ({ ...all, [key]: saved ? "Lista enviada e salva." : "Lista enviada à TV, mas não salva na conta." }));
          } catch (error) {
            setResults((all) => ({ ...all, [key]: `Envio não confirmado: ${error instanceof Error ? error.message : "confira no aplicativo"}. A migração não foi repetida.` }));
          }
        }
      })().finally(() => { lock.current = false; setBusy(false); setSelected([]); });
    }}>Confirmar envio às TVs · {selected.length}</Button>}
  </section>;
}
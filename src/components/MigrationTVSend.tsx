import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { matchingCustomerDevices } from "@/lib/migration-targets";
import { replaceMigratedPlaylistTo } from "@/lib/device-session";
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
  const targets = playlists.flatMap((playlist) => {
    const sentDeviceIds = clients.filter((client) => results[`${playlist.oldUrl}:${client.id}`]).map((client) => client.id);
    return matchingCustomerDevices(clients, playlist.oldUrl, sentDeviceIds).map((client) => ({ client, playlist, key: `${playlist.oldUrl}:${client.id}`, supported: !!getDriver(client.appId) }));
  });
  if (!playlists.length) return null;
  return <section className="space-y-3 border-t pt-4">
    <h3 className="font-semibold">Enviar a nova lista aos aplicativos do cliente</h3>
    {playlists.filter((playlist) => !playlist.url).map((playlist) => <label key={playlist.oldUrl} className="block space-y-1 text-sm">
      <span>Nova lista de {playlist.label || "cliente migrado"} (o painel não a devolveu automaticamente)</span>
      <Input aria-label={`Nova lista de ${playlist.label || "cliente migrado"}`} placeholder="Cole o novo link M3U" value={links[playlist.oldUrl] ?? ""} disabled={busy} onChange={(e) => setLinks((all) => ({ ...all, [playlist.oldUrl]: e.target.value }))} />
    </label>)}
    {!ready && <p className="text-sm text-muted-foreground">Carregando aparelhos…</p>}
    {ready && !targets.length && <p className="text-sm text-muted-foreground">Não foi possível identificar com segurança o cliente da lista nos aparelhos cadastrados. Confira o usuário da lista e os aplicativos em Clientes.</p>}
    {targets.map(({ client, playlist, key, supported }) => <div key={key} className="space-y-1">
      <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5 shrink-0" disabled={busy || !supported || !!results[key] || !validUrl(linkFor(playlist))} checked={selected.includes(key)} onCheckedChange={(checked) => setSelected((all) => checked ? [...new Set([...all, key])] : all.filter((id) => id !== key))} /><span className="min-w-0 break-words">{client.name} · {findApp(client.appId)?.name ?? client.appId} · {client.mac} → {playlist.name}</span></label>
      {!supported && <p className="text-sm text-muted-foreground">Envio indisponível para este aplicativo.</p>}
      {supported && getDriver(client.appId)?.uploadPage && <p className="text-sm text-muted-foreground">Este app recebe a nova lista, mas a antiga precisa ser removida na TV.</p>}
      {results[key] && <p role="status" className="text-sm text-muted-foreground">{results[key]}</p>}
    </div>)}
    {!!targets.length && <Button disabled={busy || !ready || !selected.length} onClick={() => {
      if (lock.current) return;
      lock.current = true; setBusy(true);
      void (async () => {
        for (const { client, playlist, key } of targets.filter((target) => target.supported && !results[target.key] && selected.includes(target.key) && validUrl(linkFor(target.playlist)))) {
          setResults((all) => ({ ...all, [key]: "Envio solicitado…" }));
          try {
            const updated = await replaceMigratedPlaylistTo(client, { id: "", name: playlist.name, url: linkFor(playlist), status: "active" }, playlist.oldUrl);
            const saved = await setClients((all) => all.map((item) => item.id === client.id ? { ...item, playlists: updated.playlists } : item));
            setResults((all) => ({ ...all, [key]: [updated.warning || "Lista enviada e salva.", !saved ? "Não foi possível salvar na conta; confira a TV antes de reenviar." : ""].filter(Boolean).join(" ") }));
          } catch (error) {
            setResults((all) => ({ ...all, [key]: `Envio não confirmado: ${error instanceof Error ? error.message : "confira no aplicativo"}. A migração não foi repetida.` }));
          }
        }
      })().finally(() => { lock.current = false; setBusy(false); setSelected([]); });
    }}>Confirmar envio aos apps · {selected.length}</Button>}
  </section>;
}
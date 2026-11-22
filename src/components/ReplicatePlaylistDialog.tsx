import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { findApp } from "@/lib/app-catalog";
import type { Client, Playlist } from "@/lib/clients";

/** Pick any of the account's devices to receive a playlist read from the connected one. */
export function ReplicatePlaylistDialog({ playlist, devices, onClose, onSend }: { playlist: Playlist | null; devices: Client[]; onClose: () => void; onSend: (p: Playlist, targets: Client[]) => void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((c) => !q || [c.name, c.mac, c.notes ?? "", findApp(c.appId)?.name ?? ""].some((v) => v.toLowerCase().includes(q)));
  }, [devices, query]);
  const allShown = shown.length > 0 && shown.every((c) => picked.has(c.id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const close = () => { setPicked(new Set()); setQuery(""); onClose(); };
  return (
    <Dialog open={!!playlist} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar "{playlist?.name}" para outros aparelhos</DialogTitle>
          <DialogDescription>Escolha os aparelhos deste mesmo cliente que vão receber esta lista. Aparelhos de outros clientes não aparecem aqui.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por nome, app ou MAC" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm font-bold">
          <Checkbox checked={allShown} onCheckedChange={() => setPicked((s) => { const n = new Set(s); shown.forEach((c) => (allShown ? n.delete(c.id) : n.add(c.id))); return n; })} />
          Selecionar todos ({shown.length})
        </label>
        <div className="max-h-72 divide-y overflow-y-auto rounded-xl border">
          {shown.length === 0 ? <p className="p-4 text-center text-sm text-muted-foreground">Este cliente possui apenas 1 aparelho cadastrado. Vincule outro aparelho a este cliente para poder replicar a lista.</p> : shown.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-3 p-3">
              <Checkbox checked={picked.has(c.id)} onCheckedChange={() => toggle(c.id)} />
              <div className="min-w-0">
                <div className="truncate font-bold">{c.name}{c.notes ? ` · ${c.notes}` : ""}</div>
                <div className="truncate font-mono text-xs text-muted-foreground">{findApp(c.appId)?.name ?? c.appId} · {c.mac}</div>
              </div>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={close}>Cancelar</Button>
          <Button className="bg-cta text-primary-foreground" disabled={!picked.size || !playlist} onClick={() => { if (playlist) onSend(playlist, devices.filter((c) => picked.has(c.id))); close(); }}>Enviar para {picked.size}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

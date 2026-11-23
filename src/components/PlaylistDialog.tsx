import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppLogo } from "@/components/AppLogo";
import { findApp } from "@/lib/app-catalog";
import type { Client, Playlist } from "@/lib/clients";
import { TrialPlaylistBox } from "@/components/TrialPlaylistBox";
import { X3MigrateBox } from "@/components/X3MigrateBox";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { OWN_DNS_KEY, swapDns, type OwnDns } from "@/lib/own-dns";

export function PlaylistDialog({ open, initial, siblings, chooseDevices = false, contact, onClose, onSave }: { contact?: Client | undefined; open: boolean; initial: Playlist | null; siblings: Client[]; chooseDevices?: boolean; onClose: () => void; onSave: (p: Playlist, targets?: Client[]) => void }) {
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"m3u" | "xtream">("m3u");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [host, setHost] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [pin, setPin] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const [ownDns] = useCloudStore<OwnDns[]>(OWN_DNS_KEY, []);
  const [dnsId, setDnsId] = useState("");
  const pickDns = (d: OwnDns) => {
    setDnsId(d.id);
    if (mode === "m3u") { if (url.trim()) setUrl(swapDns(url, d.url)); else toast.info("Cole a lista e a DNS será trocada"); }
    else setHost(d.url.trim().replace(/\/+$/, ""));
  };
  if (open && !wasOpen) {
    setWasOpen(true);
    setMode("m3u"); setName(initial?.name ?? ""); setUrl(initial?.url ?? ""); setPin(initial?.pin ?? ""); setHost(""); setUser(""); setPass(""); setTargets(new Set()); setDnsId("");
  }
  if (!open && wasOpen) setWasOpen(false);
  function submit() {
    const finalUrl = mode === "m3u" ? url.trim()
      : `${host.trim().replace(/\/+$/, "")}/get.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&type=m3u_plus&output=ts`;
    if (!name.trim()) { toast.error("Informe o nome da lista"); return; }
    try { new URL(finalUrl); } catch { toast.error("Link ou servidor inválido"); return; }
    if (pin && !/^\d{4}$/.test(pin)) { toast.error("O PIN deve ter 4 dígitos"); return; }
    if (chooseDevices && !siblings.some((c) => targets.has(c.id))) { toast.error("Escolha pelo menos um aparelho"); return; }
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: name.trim(), url: finalUrl, pin: pin || undefined, status: "active" }, initial ? [] : siblings.filter((c) => targets.has(c.id)));
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="min-w-0 grid-cols-[minmax(0,1fr)] overflow-x-hidden [&>*]:min-w-0">
        <DialogHeader><DialogTitle>{initial ? "Editar playlist" : "Adicionar playlist"}</DialogTitle></DialogHeader>
        <Tabs value={mode} onValueChange={(v) => setMode(v as "m3u" | "xtream")}>
          <TabsList className="grid w-full min-w-0 grid-cols-2"><TabsTrigger className="min-w-0" value="m3u">M3U completa</TabsTrigger><TabsTrigger className="min-w-0" value="xtream">Xtream Codes</TabsTrigger></TabsList>
        </Tabs>
        <div className="space-y-3">
          {chooseDevices && !initial && mode === "m3u" && <TrialPlaylistBox key={String(wasOpen)} clientName={(contact ?? siblings[0])?.name ?? ""} clientPhone={(contact ?? siblings[0])?.whatsapp ?? ""} onGenerated={(u, n) => { setUrl(u); setName(n); setDnsId(""); }} />}
          <Input placeholder="Nome da lista (máx. 30)" maxLength={30} value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} />
          {mode === "m3u" ? (
            <Input placeholder="http://servidor:8080/get.php?..." value={url} onChange={(e) => { const d = ownDns.find((x) => x.id === dnsId); setUrl(d ? swapDns(e.target.value, d.url) : e.target.value); }} className="font-mono" />
          ) : (
            <>
              <Input placeholder="http://servidor.com:8080" value={host} onChange={(e) => setHost(e.target.value)} className="font-mono" />
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Usuário" value={user} onChange={(e) => setUser(e.target.value)} />
                <Input placeholder="Senha" value={pass} onChange={(e) => setPass(e.target.value)} />
              </div>
            </>
          )}
          {ownDns.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-muted-foreground">Usar minha DNS própria</div>
              <div className="flex flex-wrap gap-2">
                {ownDns.map((d) => (
                  <Button key={d.id} type="button" size="sm" variant={dnsId === d.id ? "default" : "outline"} onClick={() => pickDns(d)}>{d.name}</Button>
                ))}
                {dnsId && <Button type="button" size="sm" variant="ghost" onClick={() => setDnsId("")}>Não trocar</Button>}
              </div>
            </div>
          )}
          {mode === "m3u" && <X3MigrateBox url={url} contact={contact ?? siblings[0]} onMigrated={(u, n) => { setUrl(u); if (n) setName(n); setDnsId(""); }} />}
          <Input placeholder="PIN de proteção (opcional, 4 dígitos)" maxLength={4} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          {!initial && siblings.length > 0 && (
            <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <span className="min-w-0 text-sm font-bold">{chooseDevices ? "Enviar para quais aparelhos?" : "Enviar também para as outras TVs deste cliente"}</span>
                <Button type="button" variant="ghost" size="sm" className="shrink-0 text-xs font-semibold text-primary" onClick={() => setTargets(targets.size === siblings.length ? new Set() : new Set(siblings.map((c) => c.id)))}>{targets.size === siblings.length ? "Nenhuma" : "Todas"}</Button>
              </div>
              {siblings.map((c) => { const a = findApp(c.appId); return (
                <label key={c.id} className="flex min-w-0 cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={targets.has(c.id)} onCheckedChange={() => setTargets((t) => { const n = new Set(t); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                  {a && <AppLogo app={a} size={24} />}
                  <span className="min-w-0 flex-1 truncate"><b>{a?.name ?? c.appId}</b> · <span className="font-mono text-xs text-muted-foreground">{c.mac}</span>{c.notes ? <span className="text-muted-foreground"> · {c.notes}</span> : null}</span>
                </label>
              ); })}
            </div>
          )}
        </div>
        <DialogFooter><Button disabled={chooseDevices && targets.size === 0} className="w-full min-w-0 max-w-full whitespace-normal sm:w-auto" onClick={submit}>{chooseDevices ? `Enviar para ${targets.size} aparelho(s)` : targets.size && !initial ? `Salvar em ${targets.size + 1} aparelhos` : "Salvar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


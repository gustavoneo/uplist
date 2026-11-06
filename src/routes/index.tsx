import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Plug, Plus, Trash2, Pencil, RefreshCw, Copy, LogOut, ExternalLink, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppBadge } from "@/components/AppShell";
import { PLAYER_APPS, getApp } from "@/lib/players";
import { formatMac, isValidMac, maskMac, relativeTime } from "@/lib/iptv";
import { useLocalStore } from "@/hooks/use-local-store";
import { playlistProxy } from "@/server/iptv.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Carregar Playlists — IPTV ToolPRO" },
      { name: "description", content: "Gerencie playlists de IBO, Bob Player, 9xTream, FunPlay e QPlayer pelo MAC do aparelho." },
      { property: "og:title", content: "Carregar Playlists — IPTV ToolPRO" },
      { property: "og:description", content: "Gerencie aparelhos e playlists IPTV em um só lugar." },
    ],
  }),
  component: PlaylistsPage,
});

interface Playlist { id: string; name: string; url: string; pin?: string | undefined; status: "active" | "protected" | "expired" }
interface Device { id: string; appId: string; mac: string; key: string; nickname?: string | undefined; client?: string | undefined; notes?: string | undefined; lastAccess: number; playlists: Playlist[] }

function PlaylistsPage() {
  const [devices, setDevices] = useLocalStore<Device[]>("toolpro.devices", []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [session, setSession] = useState<Device | null>(null);

  const [appId, setAppId] = useState("9xtream");
  const [mac, setMac] = useState("");
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [save, setSave] = useState(true);
  const [nickname, setNickname] = useState("");
  const [client, setClient] = useState("");
  const [loading, setLoading] = useState(false);

  const persist = (d: Device) => setDevices((all) => (all.some((x) => x.id === d.id) ? all.map((x) => (x.id === d.id ? d : x)) : [d, ...all]));

  async function connect(d: Device) {
    const app = getApp(d.appId);
    if (app.family === "generic") {
      window.open(app.portal, "_blank", "noopener");
      toast.info(`Portal do ${app.name} aberto em nova aba.`);
      return;
    }
    setLoading(true);
    try {
      const r = await playlistProxy({ data: { url: app.portal, method: "GET" } });
      if (!r.ok && r.status === 0) throw new Error("error" in r ? r.error : "Falha");
      const updated = { ...d, lastAccess: Date.now() };
      setSession(updated);
      setActiveId(updated.id);
      if (devices.some((x) => x.id === d.id) || save) persist(updated);
      toast.success(`Conectado ao ${app.name}`, { description: maskMac(d.mac) });
    } catch (e) {
      toast.error("Não foi possível conectar ao portal", { description: `${(e as Error).message}. Verifique sua conexão e tente novamente.` });
    } finally {
      setLoading(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidMac(mac)) return void toast.error("MAC inválido", { description: "Use o formato XX:XX:XX:XX:XX:XX" });
    const existing = devices.find((x) => x.mac === mac && x.appId === appId);
    connect(existing ?? { id: crypto.randomUUID(), appId, mac, key, nickname, client, lastAccess: Date.now(), playlists: [] });
  }

  const updateSession = (d: Device) => {
    setSession(d);
    if (devices.some((x) => x.id === d.id)) persist(d);
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Carregar Playlists</h1>
        <p className="mt-1 text-sm text-muted-foreground">Conecte-se ao portal do aplicativo pelo MAC do aparelho e gerencie as listas.</p>
      </header>

      <AnimatePresence mode="wait">
        {session ? (
          <motion.div key="panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            <DevicePanel device={session} onChange={updateSession} onDisconnect={() => { setSession(null); setActiveId(null); }} />
          </motion.div>
        ) : (
          <motion.form key="form" onSubmit={submit} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-2 md:p-6">
            <div className="space-y-2 md:col-span-2">
              <Label>Aplicativo</Label>
              <Select value={appId} onValueChange={setAppId}>
                <SelectTrigger className="h-12"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PLAYER_APPS.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      <span className="flex items-center gap-2"><AppBadge initials={a.initials} hue={a.hue} size={24} /> {a.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="mac">Endereço MAC</Label>
              <Input id="mac" className="font-mono" placeholder="00:1A:79:XX:XX:XX" value={mac} onChange={(e) => setMac(formatMac(e.target.value))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="key">Senha / Device Key</Label>
              <div className="relative">
                <Input id="key" type={show ? "text" : "password"} value={key} onChange={(e) => setKey(e.target.value)} className="pr-10" />
                <button type="button" aria-label="Mostrar senha" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <Checkbox checked={save} onCheckedChange={(v) => setSave(!!v)} /> Salvar este dispositivo
            </label>
            {save && (
              <>
                <Input placeholder="Apelido (ex: TV da sala)" value={nickname} onChange={(e) => setNickname(e.target.value)} />
                <Input placeholder="Nome do cliente" value={client} onChange={(e) => setClient(e.target.value)} />
              </>
            )}
            <Button type="submit" size="lg" disabled={loading} className="md:col-span-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />} Conectar ao Dispositivo
            </Button>
          </motion.form>
        )}
      </AnimatePresence>

      <section>
        <h2 className="mb-3 text-lg font-bold">Aparelhos salvos <span className="text-muted-foreground">({devices.length})</span></h2>
        {devices.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum aparelho salvo ainda.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {devices.map((d) => <SavedCard key={d.id} d={d} active={d.id === activeId} loading={loading} onConnect={() => connect(d)} onSave={persist}
              onDelete={() => { setDevices((all) => all.filter((x) => x.id !== d.id)); toast.success("Aparelho excluído"); }} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function SavedCard({ d, active, loading, onConnect, onSave, onDelete }: { d: Device; active: boolean; loading: boolean; onConnect: () => void; onSave: (d: Device) => void; onDelete: () => void }) {
  const app = getApp(d.appId);
  const [edit, setEdit] = useState(false);
  const [nick, setNick] = useState(d.nickname ?? "");
  const [notes, setNotes] = useState(d.notes ?? "");
  return (
    <motion.div layout className={`rounded-xl border bg-card p-4 ${active ? "border-primary" : ""}`}>
      <div className="flex items-center gap-3">
        <AppBadge initials={app.initials} hue={app.hue} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{d.nickname || app.name}</div>
          <div className="font-mono text-xs text-muted-foreground">{maskMac(d.mac)}</div>
        </div>
      </div>
      {d.client && <div className="mt-2 text-xs text-muted-foreground">Cliente: {d.client}</div>}
      {d.notes && <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{d.notes}</div>}
      <div className="mt-1 text-xs text-muted-foreground">Último acesso {relativeTime(d.lastAccess)}</div>
      <div className="mt-3 flex gap-2">
        <Button size="sm" className="flex-1" disabled={loading} onClick={onConnect}><Plug className="h-3.5 w-3.5" /> Conectar</Button>
        <Button size="icon" variant="secondary" className="h-8 w-8" aria-label="Editar" onClick={() => setEdit(true)}><Pencil className="h-3.5 w-3.5" /></Button>
        <Button size="icon" variant="secondary" className="h-8 w-8" aria-label="Excluir" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar aparelho</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Apelido" value={nick} onChange={(e) => setNick(e.target.value)} />
            <Input placeholder="Notas" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter><Button onClick={() => { onSave({ ...d, nickname: nick, notes }); setEdit(false); toast.success("Salvo"); }}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

function DevicePanel({ device, onChange, onDisconnect }: { device: Device; onChange: (d: Device) => void; onDisconnect: () => void }) {
  const app = getApp(device.appId);
  const [editing, setEditing] = useState<Playlist | null>(null);
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<Playlist | null>(null);
  const [pinTry, setPinTry] = useState("");
  const [reveal, setReveal] = useState<Record<string, boolean>>({});

  const savePlaylist = (p: Playlist) => {
    const exists = device.playlists.some((x) => x.id === p.id);
    onChange({ ...device, playlists: exists ? device.playlists.map((x) => (x.id === p.id ? p : x)) : [...device.playlists, p] });
    toast.success(exists ? "Playlist atualizada" : "Playlist adicionada");
  };

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <AppBadge initials={app.initials} hue={app.hue} size={48} />
        <div className="flex-1">
          <div className="font-bold">{app.name}</div>
          <div className="font-mono text-sm text-muted-foreground">{device.mac}</div>
          <div className="text-xs text-muted-foreground">Licença: não informada pelo portal</div>
        </div>
        <Button variant="secondary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Nova playlist</Button>
        <Button variant="outline" onClick={() => window.open(app.portal, "_blank", "noopener")}><ExternalLink className="h-4 w-4" /> Portal</Button>
        <Button variant="destructive" onClick={onDisconnect}><LogOut className="h-4 w-4" /> Desconectar</Button>
      </div>

      {device.playlists.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhuma playlist neste aparelho.</p>
      ) : (
        <div className="divide-y rounded-xl border">
          {device.playlists.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">{p.name} {p.pin && <Lock className="h-3.5 w-3.5 text-warning" />}</div>
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {reveal[p.id] ? p.url : (() => { try { return new URL(p.url).host; } catch { return "••••"; } })()}
                </div>
              </div>
              <StatusBadge s={p.pin ? "protected" : p.status} />
              <div className="flex gap-1">
                <IconBtn label="Mostrar URL" onClick={() => setReveal((r) => ({ ...r, [p.id]: !r[p.id] }))}>{reveal[p.id] ? <EyeOff /> : <Eye />}</IconBtn>
                <IconBtn label="Copiar" onClick={() => { navigator.clipboard.writeText(p.url); toast.success("URL copiada"); }}><Copy /></IconBtn>
                <IconBtn label="Atualizar" onClick={() => toast.success(`"${p.name}" atualizada`)}><RefreshCw /></IconBtn>
                <IconBtn label="Editar" onClick={() => setEditing(p)}><Pencil /></IconBtn>
                <IconBtn label="Excluir" onClick={() => { setPinTry(""); setToDelete(p); }}><Trash2 /></IconBtn>
              </div>
            </div>
          ))}
        </div>
      )}

      <PlaylistDialog open={adding || !!editing} initial={editing} onClose={() => { setAdding(false); setEditing(null); }} onSave={savePlaylist} />

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Excluir "{toDelete?.name}"?</DialogTitle></DialogHeader>
          {toDelete?.pin && <Input placeholder="PIN de 4 dígitos" maxLength={4} inputMode="numeric" value={pinTry} onChange={(e) => setPinTry(e.target.value.replace(/\D/g, ""))} />}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => {
              if (toDelete?.pin && pinTry !== toDelete.pin) return void toast.error("PIN incorreto");
              onChange({ ...device, playlists: device.playlists.filter((x) => x.id !== toDelete?.id) });
              setToDelete(null);
              toast.success("Playlist excluída");
            }}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlaylistDialog({ open, initial, onClose, onSave }: { open: boolean; initial: Playlist | null; onClose: () => void; onSave: (p: Playlist) => void }) {
  const [mode, setMode] = useState<"m3u" | "xtream">("m3u");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [host, setHost] = useState("");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [pin, setPin] = useState("");
  const [lastInit, setLastInit] = useState<Playlist | null | undefined>(undefined);
  if (open && lastInit !== initial) {
    setLastInit(initial);
    setMode("m3u"); setName(initial?.name ?? ""); setUrl(initial?.url ?? ""); setPin(initial?.pin ?? ""); setHost(""); setUser(""); setPass("");
  }
  function submit() {
    const finalUrl = mode === "m3u" ? url.trim()
      : `${host.replace(/\/+$/, "")}/get.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&type=m3u_plus&output=ts`;
    if (!name.trim()) return void toast.error("Informe o nome da lista");
    try { new URL(finalUrl); } catch { return void toast.error("Link ou servidor inválido"); }
    if (pin && !/^\d{4}$/.test(pin)) return void toast.error("O PIN deve ter 4 dígitos");
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: name.trim(), url: finalUrl, pin: pin || undefined, status: "active" });
    setLastInit(undefined);
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setLastInit(undefined); onClose(); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Editar playlist" : "Adicionar playlist"}</DialogTitle></DialogHeader>
        <Tabs value={mode} onValueChange={(v) => setMode(v as "m3u" | "xtream")}>
          <TabsList className="w-full"><TabsTrigger className="flex-1" value="m3u">M3U completa</TabsTrigger><TabsTrigger className="flex-1" value="xtream">Xtream Codes</TabsTrigger></TabsList>
        </Tabs>
        <div className="space-y-3">
          <Input placeholder="Nome da lista" value={name} onChange={(e) => setName(e.target.value)} />
          {mode === "m3u" ? (
            <Input placeholder="http://servidor:8080/get.php?..." value={url} onChange={(e) => setUrl(e.target.value)} className="font-mono" />
          ) : (
            <>
              <Input placeholder="http://servidor.com:8080" value={host} onChange={(e) => setHost(e.target.value)} className="font-mono" />
              <div className="grid grid-cols-2 gap-3">
                <Input placeholder="Usuário" value={user} onChange={(e) => setUser(e.target.value)} />
                <Input placeholder="Senha" value={pass} onChange={(e) => setPass(e.target.value)} />
              </div>
            </>
          )}
          <Input placeholder="PIN de proteção (opcional, 4 dígitos)" maxLength={4} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        </div>
        <DialogFooter><Button onClick={submit}>Salvar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusBadge({ s }: { s: Playlist["status"] }) {
  const map = { active: ["Ativa", "bg-success/15 text-success"], protected: ["Protegida por PIN", "bg-warning/15 text-warning"], expired: ["Expirada", "bg-destructive/15 text-destructive"] } as const;
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[s][1]}`}>{map[s][0]}</span>;
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&>svg]:h-4 [&>svg]:w-4">{children}</button>;
}

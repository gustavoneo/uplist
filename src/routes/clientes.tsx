import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2, Users, ListVideo, Play, Wifi, Phone, Layers, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppLogo } from "@/components/AppLogo";
import { APP_CATALOG, findApp } from "@/lib/app-catalog";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { formatMac, formatPhone, isValidMac, relativeTime } from "@/lib/iptv";
import { useLocalStore } from "@/hooks/use-local-store";

export const Route = createFileRoute("/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes — UpLIST" },
      { name: "description", content: "Cadastre clientes com aplicativo, MAC e Device Key." },
      { property: "og:title", content: "Clientes — UpLIST" },
      { property: "og:description", content: "Cadastro de clientes IPTV com app, MAC e Device Key." },
    ],
  }),
  component: ClientsPage,
});

const FALLBACK_APP = APP_CATALOG[0]!;

function ClientsPage() {
  const [clients, setClients] = useLocalStore<Client[]>(CLIENTS_KEY, []);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Client | null>(null);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Client | null>(null);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const d = t.replace(/\D/g, "");
    return clients.filter((c) => !t || c.name.toLowerCase().includes(t) || c.mac.toLowerCase().includes(t)
      || (findApp(c.appId)?.name.toLowerCase().includes(t) ?? false) || (!!d && (c.whatsapp ?? "").replace(/\D/g, "").includes(d)));
  }, [clients, q]);

  function save(c: Client) {
    setClients((all) => (all.some((x) => x.id === c.id) ? all.map((x) => (x.id === c.id ? c : x)) : [c, ...all]));
    toast.success(editing ? "Cliente atualizado" : "Cliente cadastrado");
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5 md:p-7">
        <div className="relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl bg-hero p-5 text-primary-foreground shadow-glow md:p-6">
          <div className="pointer-events-none absolute inset-0 hero-grid" /><div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full bg-primary/50 blur-3xl" /><div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/40 to-transparent" />
          <div className="relative grid h-14 w-14 place-items-center rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 ring-1 ring-inset ring-primary/40 backdrop-blur"><Users className="h-6 w-6" /></div>
          <div className="relative flex-1">
            <h1 className="text-2xl font-black tracking-tight">Clientes</h1>
            <p className="text-sm text-primary-foreground/75">Cadastre cada cliente com o aplicativo, o MAC e a Device Key dele.</p>
          </div>
          <Button className="relative bg-cta-glass h-11 px-5 rounded-xl font-bold" onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="h-4 w-4" /> Cadastrar cliente
          </Button>
        </div>
        <div className="relative mt-5">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-11 rounded-xl bg-card pl-9" placeholder="Buscar por nome, WhatsApp, MAC ou aplicativo..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </section>

      <section className="panel p-5 md:p-6">
        <h2 className="mb-4 text-lg font-extrabold">Clientes cadastrados ({list.length})</h2>
        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            {clients.length === 0 ? 'Nenhum cliente ainda. Clique em "Cadastrar cliente".' : "Nenhum cliente encontrado."}
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => {
              const app = findApp(c.appId) ?? FALLBACK_APP;
              return (
                <div key={c.id} className="client-card rounded-3xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-foreground shadow-[0_0_18px_-4px_var(--color-primary)] ring-1 ring-primary/50 [&>*]:h-full! [&>*]:w-full! [&>*]:scale-[1.4] [&>*]:rounded-none"><AppLogo app={app} size={56} /></div>
                    <div className="min-w-0 flex-1 border-l border-border pl-3">
                      <div className="truncate text-lg font-extrabold">{c.name}</div>
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-highlight/50 bg-highlight/15 px-2 py-0.5 text-[10px] font-extrabold uppercase text-accent-foreground dark:text-highlight">
                        <Play className="h-2.5 w-2.5" /> {app.name}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-2">
                    <div className="client-tile flex items-center gap-2 rounded-xl p-2.5">
                      <Wifi className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0"><div className="text-[10px] text-muted-foreground">MAC</div><div className="truncate font-mono text-xs font-bold">{c.mac.toUpperCase()}</div></div>
                    </div>
                    <div className="client-tile flex items-center gap-2 rounded-xl p-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0"><div className="text-[10px] text-muted-foreground">Telefone</div><div className="truncate text-xs font-bold">{c.whatsapp ? formatPhone(c.whatsapp) : "—"}</div></div>
                    </div>
                  </div>
                  {c.notes && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{c.notes}</p>}
                  <div className="client-tile mt-2 flex items-center gap-2 rounded-xl px-3 py-2">
                    <Layers className="h-4 w-4 text-primary" />
                    <span className="flex-1 text-sm font-bold">Playlists <span className="text-[11px] font-normal text-muted-foreground">· {relativeTime(c.lastAccess)}</span></span>
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-primary-foreground">{c.playlists.length} {c.playlists.length === 1 ? "lista" : "listas"}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button asChild className="bg-cta h-10 flex-1 rounded-xl text-primary-foreground">
                      <Link to="/" search={{ client: c.id }}><ListVideo className="h-4 w-4" /> Abrir playlists <ChevronRight className="ml-auto h-4 w-4" /></Link>
                    </Button>
                    <Button size="icon" variant="ghost" className="client-tile text-foreground h-10 w-10 rounded-xl" aria-label="Editar" onClick={() => { setEditing(c); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="outline" className="h-10 w-10 rounded-xl border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20" aria-label="Excluir" onClick={() => setToDelete(c)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ClientForm open={open} initial={editing} onClose={() => setOpen(false)} onSave={save}
        isDuplicate={(mac, appId, id) => clients.some((x) => x.mac === mac && x.appId === appId && x.id !== id)} />

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Excluir o cliente "{toDelete?.name}"?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">As playlists salvas desse cliente também serão apagadas.</p>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => { setClients((all) => all.filter((x) => x.id !== toDelete?.id)); setToDelete(null); toast.success("Cliente excluído"); }}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ClientForm({ open, initial, onClose, onSave, isDuplicate }: {
  open: boolean; initial: Client | null; onClose: () => void; onSave: (c: Client) => void;
  isDuplicate: (mac: string, appId: string, id: string | undefined) => boolean;
}) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [appId, setAppId] = useState(FALLBACK_APP.id);
  const [appQ, setAppQ] = useState("");
  const [mac, setMac] = useState("");
  const [key, setKey] = useState("");
  const [notes, setNotes] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setName(initial?.name ?? ""); setWhatsapp(initial?.whatsapp ?? ""); setAppId(initial?.appId ?? FALLBACK_APP.id);
    setMac(initial?.mac ?? ""); setKey(initial?.key ?? ""); setNotes(initial?.notes ?? ""); setAppQ("");
  }
  if (!open && wasOpen) setWasOpen(false);

  const apps = APP_CATALOG.filter((a) => !appQ || a.name.toLowerCase().includes(appQ.toLowerCase()));

  function submit() {
    if (!name.trim()) { toast.error("Informe o nome do cliente"); return; }
    if (!isValidMac(mac)) { toast.error("MAC inválido", { description: "Use o formato XX:XX:XX:XX:XX:XX" }); return; }
    if (isDuplicate(mac, appId, initial?.id)) { toast.error("Já existe um cliente com esse MAC nesse aplicativo"); return; }
    onSave({
      id: initial?.id ?? crypto.randomUUID(), name: name.trim(), whatsapp: whatsapp.trim() || undefined, notes: notes.trim() || undefined,
      appId, mac, key, lastAccess: initial?.lastAccess ?? Date.now(), playlists: initial?.playlists ?? [],
    });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{initial ? "Editar cliente" : "Cadastrar cliente"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Nome do cliente" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Telefone (21)99999-9999" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(formatPhone(e.target.value))} />
          </div>
          <div className="space-y-2 rounded-xl border p-2">
            <Input className="h-8" placeholder="Pesquisar aplicativo..." value={appQ} onChange={(e) => setAppQ(e.target.value)} />
            <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto">
              {apps.map((a) => (
                <button key={a.id} type="button" onClick={() => setAppId(a.id)}
                  className={`flex items-center gap-2 rounded-lg border p-1.5 text-left text-xs font-bold uppercase ${a.id === appId ? "border-highlight bg-highlight-soft" : "bg-card"}`}>
                  <AppLogo app={a} size={24} /> <span className="truncate">{a.name}</span>
                </button>
              ))}
            </div>
          </div>
          <Input className="font-mono" placeholder="MAC (XX:XX:XX:XX:XX:XX)" value={mac} onChange={(e) => setMac(formatMac(e.target.value))} />
          <Input placeholder="Device Key / Senha do app" value={key} onChange={(e) => setKey(e.target.value)} />
          <Input placeholder="Observações (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <DialogFooter><Button className="bg-cta text-primary-foreground" onClick={submit}>{initial ? "Salvar" : "Cadastrar"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

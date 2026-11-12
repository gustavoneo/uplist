import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MANUAL_APPS } from "@/lib/app-catalog";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { formatPhone } from "@/lib/iptv";
import { useCloudStore } from "@/hooks/use-cloud-store";

export const Route = createFileRoute("/_authenticated/manual-apps")({
  head: () => ({
    meta: [
      { title: "Ativação Manual — UpLIST" },
      { name: "description", content: "Apps que exigem envio manual da lista pelo site oficial: copie o MAC e abra o site." },
      { property: "og:title", content: "Ativação Manual — UpLIST" },
      { property: "og:description", content: "Envio manual de listas para apps com verificação de robô." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ManualAppsPage,
});

const copy = async (text: string, what: string) => {
  if (!text.trim()) { toast.error(`Preencha ${what} primeiro`); return; }
  try { await navigator.clipboard.writeText(text.trim()); toast.success(`${what} copiado`); } catch { toast.error("Não foi possível copiar"); }
};

function ManualAppsPage() {
  const [clients, setClients] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [appId, setAppId] = useState(MANUAL_APPS[0]!.id);
  const app = MANUAL_APPS.find((a) => a.id === appId)!;
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [mac, setMac] = useState("");
  const [devKey, setDevKey] = useState("");
  const list = useMemo(() => clients.filter((c) => c.appId === appId), [clients, appId]);

  const add = async () => {
    if (!name.trim() || !mac.trim()) { toast.error("Informe nome e MAC"); return; }
    if (app.needsKey && !devKey.trim()) { toast.error("Informe a Device Key"); return; }
    const c: Client = { id: crypto.randomUUID(), name: name.trim(), whatsapp: whatsapp.trim() || undefined, appId, mac: mac.trim().toUpperCase(), key: app.needsKey ? devKey.trim() : "", lastAccess: Date.now(), playlists: [] };
    if (!await setClients((all) => [c, ...all])) return;
    setName(""); setWhatsapp(""); setMac(""); setDevKey("");
    toast.success("Cliente cadastrado");
  };
  const open = (m: string) => { void copy(m, "MAC"); window.open(app.site, "_blank", "noopener,noreferrer"); };

  return (
    <div className="w-full space-y-5 p-1 sm:p-4">
      <div>
        <h1 className="text-xl font-black sm:text-2xl">Ativação Manual</h1>
        <p className="text-sm text-muted-foreground">Apps que não aceitam envio automático da lista.</p>
      </div>

      <div className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
        <p>Estes sites exigem a confirmação "Não sou um robô". Toque em <b>Copiar MAC e abrir site</b>, cole o MAC, marque a caixa e envie a lista por lá.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {MANUAL_APPS.map((a) => (
          <button key={a.id} onClick={() => setAppId(a.id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold ${a.id === appId ? "border-primary bg-primary/10" : "bg-card"}`}>
            <img src={a.logo} alt="" className="h-8 w-8 overflow-hidden rounded-lg bg-card object-contain ring-1 ring-border" /> {a.name}
          </button>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl border bg-card p-4">
        <div className="text-sm font-bold">Novo cliente no {app.name}</div>
        <div className={`grid gap-3 ${app.needsKey ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <div className="space-y-1.5"><Label htmlFor="ma-name">Nome</Label><Input id="ma-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="ma-wa">WhatsApp</Label><Input id="ma-wa" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(formatPhone(e.target.value))} /></div>
          <div className="space-y-1.5"><Label htmlFor="ma-mac">MAC</Label><Input id="ma-mac" className="font-mono" value={mac} onChange={(e) => setMac(e.target.value.toUpperCase())} /></div>
          {app.needsKey && <div className="space-y-1.5"><Label htmlFor="ma-key">Device Key</Label><Input id="ma-key" className="font-mono" value={devKey} onChange={(e) => setDevKey(e.target.value.trim())} /></div>}
        </div>
        <Button onClick={add} className="w-full sm:w-auto"><Plus className="h-4 w-4" /> Cadastrar</Button>
      </div>

      <div className="space-y-2">
        {list.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum cliente cadastrado no {app.name}.</p>}
        {list.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3">
            <img src={app.logo} alt={app.name} className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-card object-contain ring-1 ring-border" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{c.name}</div>
              <div className="truncate text-xs font-bold text-primary">{app.name}</div>
              <div className="truncate font-mono text-xs text-muted-foreground">{c.mac.toUpperCase()}{c.whatsapp ? ` · ${c.whatsapp}` : ""}</div>
              {c.key && <div className="truncate font-mono text-xs text-muted-foreground">Key: {c.key}</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => copy(c.mac.toUpperCase(), "MAC")}><Copy className="h-4 w-4" /> MAC</Button>
              {c.key && <Button variant="outline" size="sm" onClick={() => copy(c.key, "Device Key")}><Copy className="h-4 w-4" /> Key</Button>}
              <Button size="sm" className="bg-cta text-primary-foreground" onClick={() => open(c.mac.toUpperCase())}><ExternalLink className="h-4 w-4" /> Copiar MAC e abrir site</Button>
              <Button variant="ghost" size="sm" aria-label="Excluir" onClick={() => setClients((all) => all.filter((x) => x.id !== c.id))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

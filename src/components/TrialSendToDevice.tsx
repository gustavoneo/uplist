import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Send, UserCheck, UserPlus } from "lucide-react";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { CLIENTS_KEY, findClientsByPhone, type Client } from "@/lib/clients";
import { enabledApps, findApp } from "@/lib/app-catalog";
import { hasUplistIntegration, needsDeviceKey } from "@/lib/portal-drivers";
import { isValidDeviceIdentifier } from "@/lib/device-identifier";
import { formatMac, formatPhone } from "@/lib/iptv";
import { sendPlaylistTo } from "@/lib/device-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NEW = "__new__";

/** Removes symbols/emoji many TV apps reject and fits their 30-character name limit. */
export function cleanListName(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
}

/** Sends a generated test list to a TV app, reusing the customer found by phone or creating one. */
export function TrialSendToDevice({ listName, url, initialName, initialPhone }: { listName: string; url: string; initialName: string; initialPhone: string }) {
  const [clients, setClients, ready] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone ? formatPhone(initialPhone) : "");
  const [target, setTarget] = useState(NEW);
  const [appId, setAppId] = useState("");
  const [mac, setMac] = useState("");
  const [devKey, setDevKey] = useState("");
  const [title, setTitle] = useState(() => cleanListName(listName));
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const apps = useMemo(() => enabledApps(), []);
  const found = useMemo(() => findClientsByPhone(clients, phone), [clients, phone]);
  const existing = found.find((c) => c.id === target);
  const phoneDone = phone.replace(/\D/g, "").length >= 10;

  async function send() {
    if (busy || !url) return;
    const finalName = title.trim();
    if (!finalName) { toast.error("Informe o nome da lista"); return; }
    if (!phoneDone) { toast.error("Informe o telefone do cliente para verificar o cadastro"); return; }
    let c: Client;
    if (existing) c = existing;
    else {
      if (!appId || !hasUplistIntegration(appId)) { toast.error("Escolha o app"); return; }
      if (!isValidDeviceIdentifier(appId, mac)) { toast.error("MAC inválido", { description: "Use o formato XX:XX:XX:XX:XX:XX" }); return; }
      if (needsDeviceKey(appId) && !devKey.trim()) { toast.error("Informe a Device Key do app"); return; }
      const same = clients.find((x) => x.appId === appId && x.mac === mac);
      c = same ?? { id: crypto.randomUUID(), name: found[0]?.name || name.trim() || "Sem nome", whatsapp: found[0]?.whatsapp || phone, appId, mac, key: needsDeviceKey(appId) ? devKey.trim() : "", lastAccess: Date.now(), playlists: [] };
    }
    setBusy(true);
    try {
      // Never retried automatically: the app may already have received the list.
      const playlists = await sendPlaylistTo(c, { id: "", name: finalName, url, status: "active" });
      const saved = { ...c, playlists, lastAccess: Date.now() };
      const ok = await setClients((all) => all.some((x) => x.id === c.id) ? all.map((x) => (x.id === c.id ? saved : x)) : [...all, saved]);
      if (!ok) throw new Error("Lista enviada, mas não foi salva no cadastro do cliente.");
      setSent((s) => [...s, `${findApp(c.appId)?.name ?? c.appId} (${c.mac})`]);
      toast.success(`Lista enviada para ${findApp(c.appId)?.name ?? c.appId}`, { description: existing || found.length ? "App atualizado no cadastro do cliente." : "Cliente cadastrado em Clientes." });
      setTarget(saved.id); setMac(""); setDevKey("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao enviar a lista. Confira no app antes de tentar de novo.");
    } finally { setBusy(false); }
  }

  if (!url) return null;
  return <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
    <h3 className="flex items-center gap-2 text-sm font-semibold"><Send className="size-4 text-primary" />Subir lista em um app</h3>
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor="send-phone">Telefone do cliente</Label><Input id="send-phone" inputMode="tel" value={phone} onChange={(e) => { setPhone(formatPhone(e.target.value)); setTarget(NEW); }} /></div>
      <div className="space-y-1"><Label htmlFor="send-name">Nome</Label><Input id="send-name" value={found[0]?.name ?? name} disabled={!!found.length} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
    </div>
    <div className="space-y-1"><Label htmlFor="send-title">Nome da lista no app</Label><Input id="send-title" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 30))} maxLength={30} /><p className="text-xs text-muted-foreground">Edite se o app não aceitar algum caractere do nome do servidor ({title.length}/30).</p></div>
    {phoneDone && ready && <p className="flex items-center gap-2 text-xs text-muted-foreground">
      {found.length ? <><UserCheck className="size-4 shrink-0 text-primary" />Cliente já cadastrado: {found[0]!.name} · {found.length} app(s)</> : <><UserPlus className="size-4 shrink-0" />Cliente novo — será cadastrado em Clientes.</>}
    </p>}
    {found.length > 0 && <div className="space-y-1">
      <Label>Enviar para</Label>
      <Select value={target} onValueChange={setTarget}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {found.filter((c) => hasUplistIntegration(c.appId)).map((c) => <SelectItem key={c.id} value={c.id}>{findApp(c.appId)?.name ?? c.appId} · {c.mac}{c.notes ? ` (${c.notes})` : ""}</SelectItem>)}
          <SelectItem value={NEW}>+ Novo app para este cliente</SelectItem>
        </SelectContent>
      </Select>
    </div>}
    {!existing && <div className="grid gap-2 sm:grid-cols-2">
      <div className="space-y-1 sm:col-span-2">
        <Label>App</Label>
        <Select value={appId} onValueChange={setAppId}>
          <SelectTrigger><SelectValue placeholder="Escolha o app" /></SelectTrigger>
          <SelectContent className="max-h-72">{apps.filter((a) => hasUplistIntegration(a.id)).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1"><Label htmlFor="send-mac">MAC</Label><Input id="send-mac" value={mac} onChange={(e) => setMac(formatMac(e.target.value))} placeholder="XX:XX:XX:XX:XX:XX" /></div>
      {appId && needsDeviceKey(appId) && <div className="space-y-1"><Label htmlFor="send-key">Device Key</Label><Input id="send-key" value={devKey} onChange={(e) => setDevKey(e.target.value)} /></div>}
    </div>}
    <Button className="w-full" onClick={send} disabled={busy || !ready}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Subir lista</Button>
    {sent.length > 0 && <p className="text-xs text-muted-foreground">Enviada para: {sent.join(", ")}</p>}
  </div>;
}

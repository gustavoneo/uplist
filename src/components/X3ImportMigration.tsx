import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { x3, x3Migration, m3uForUsername, clientForUsername, syncContactToX3, type X3Item, type X3MigrationItem, type X3Server } from "@/lib/x3";

const sel = "h-10 w-full rounded-md border bg-background px-3 text-sm";

/** Imports old lists from outside X3, shows the credit cost, and only charges after explicit confirmation. */
export function X3ImportMigration({ token, urls, contact, onDone }: { token: string; urls: string; contact?: { name?: string | undefined; whatsapp?: string | undefined; notes?: string | undefined } | undefined; onDone?: (newM3u: string | null, serverName: string, username: string) => void }) {
  const [batch, setBatch] = useState(""), [items, setItems] = useState<X3MigrationItem[]>([]), [picked, setPicked] = useState<Set<string>>(new Set());
  const [servers, setServers] = useState<X3Server[]>([]), [to, setTo] = useState(""), [packages, setPackages] = useState<X3Item[]>([]), [pkg, setPkg] = useState("");
  const [clients] = useCloudStore<Client[]>(CLIENTS_KEY, []);
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false);

  useEffect(() => { setBatch(""); setItems([]); setConfirm(false); }, [urls]);
  useEffect(() => { if (token) void x3.servers(token).then(setServers).catch(() => {}); }, [token]);
  useEffect(() => {
    setPkg(""); setPackages([]); if (!to) return;
    const s = servers.find((x) => x.id === to);
    if (s?.packages.length) setPackages(s.packages); else void x3.packages(token, to).then(setPackages);
  }, [to, servers, token]);

  const load = async () => {
    setBusy(true);
    try {
      const r = await x3Migration.create(token, urls.trim());
      const l = r.items.length ? r.items : await x3Migration.list(token, r.id);
      setBatch(r.id); setItems(l); setPicked(new Set(l.map((i) => i.id)));
      if (!l.length) toast.warning("O X3 não reconheceu nenhuma lista");
    } catch (e) { toast.error("Não consegui ler a lista no X3", { description: (e as Error).message }); }
    finally { setBusy(false); }
  };
  const total = items.filter((i) => picked.has(i.id)).reduce((a, i) => a + (Number(i.credits) || 0), 0);
  const serverName = servers.find((s) => s.id === to)?.name ?? "";
  const approve = async () => {
    setBusy(true);
    try {
      const reply = await x3Migration.approve(token, batch, to, pkg, [...picked]);
      const after = await x3Migration.list(token, batch).catch(() => [] as X3MigrationItem[]);
      toast.success(`Migrado para ${serverName}`);
      for (const it of items.filter((i) => picked.has(i.id))) {
        const u = after.find((a) => a.id === it.id)?.username || it.username;
        const m3u = await m3uForUsername(token, u, reply);
        const saved = contact ?? clientForUsername(clients, it.username) ?? clientForUsername(clients, u);
        if (saved) {
          try { if (await syncContactToX3(token, u, saved)) toast.success(`Nome e WhatsApp de ${saved.name} enviados ao X3`); else toast.warning("Não achei o cliente no X3 para gravar nome/WhatsApp"); }
          catch (e) { toast.warning("Migrado, mas não consegui atualizar nome/WhatsApp no X3", { description: (e as Error).message }); }
        } else toast.info("Cliente sem cadastro no UpLIST: nome/WhatsApp não enviados ao X3");
        onDone?.(m3u, serverName, u);
      }
      setItems(after.length ? after : items); setConfirm(false);
    } catch (e) { toast.error("Migração no X3 falhou", { description: (e as Error).message }); }
    finally { setBusy(false); }
  };

  if (!batch) return (
    <Button type="button" size="sm" className="w-full" disabled={busy || !urls.trim()} onClick={load}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />} Ler lista no X3 (não gasta crédito)
    </Button>
  );
  return (
    <div className="space-y-2">
      {items.map((i) => (
        <label key={i.id} className="flex min-w-0 items-center gap-2 text-sm">
          <Checkbox checked={picked.has(i.id)} onCheckedChange={() => setPicked((p) => { const n = new Set(p); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; })} />
          <span className="min-w-0 flex-1 truncate font-mono text-xs">{i.username} · venc. {i.expiry || "—"}{i.credits ? ` · ${i.credits} créd.` : ""}{i.status ? ` · ${i.status}` : ""}</span>
        </label>
      ))}
      <select className={sel} value={to} onChange={(e) => { setTo(e.target.value); setConfirm(false); }}>
        <option value="">Servidor de destino…</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select className={sel} value={pkg} onChange={(e) => { setPkg(e.target.value); setConfirm(false); }} disabled={!to}>
        <option value="">Plano…</option>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {!confirm ? (
        <Button type="button" size="sm" className="w-full" disabled={busy || !to || !pkg || !picked.size} onClick={() => setConfirm(true)}>Revisar migração</Button>
      ) : (
        <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs">
          <div><b>{picked.size}</b> cliente(s) → <b>{serverName}</b> · {packages.find((p) => p.id === pkg)?.name}. Serão debitados <b>{total ? total.toFixed(2) : "os"}</b> créditos do X3.</div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="destructive" className="flex-1" disabled={busy} onClick={approve}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Confirmar e migrar</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirm(false)}>Cancelar</Button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { dnsOf } from "@/lib/dns";
import { X3ImportMigration } from "@/components/X3ImportMigration";
import { isOwnCustomer, isX3Owner, newM3uAfterMigration, x3, X3_TOKEN_KEY, type X3Customer, type X3Item, type X3Server } from "@/lib/x3";

const sel = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const userOf = (url: string) => { try { return new URL(url).searchParams.get("username") ?? ""; } catch { return ""; } };

/** Owner-only: move the list's X3 customer to another server and fill in the new list. Hidden for everyone else. */
export function X3MigrateBox({ url, contact, onMigrated }: { url: string; contact?: { name?: string | undefined; whatsapp?: string | undefined; notes?: string | undefined } | undefined; onMigrated: (url: string, serverName: string) => void }) {
  const [owner, setOwner] = useState(false);
  const [token] = useCloudStore<string>(X3_TOKEN_KEY, "");
  const [customer, setCustomer] = useState<X3Customer | null>(null);
  const [servers, setServers] = useState<X3Server[]>([]);
  const [to, setTo] = useState(""), [packages, setPackages] = useState<X3Item[]>([]), [pkg, setPkg] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const username = userOf(url);

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setOwner(isX3Owner(data.user?.email))); }, []);
  useEffect(() => {
    setCustomer(null);
    if (!owner) return;
    if (!token) { setInfo("Conecte seu token no menu Painel X3 para usar aqui."); return; }
    if (!username) { setInfo("Cole ou abra uma lista com usuário para buscar o cliente no X3."); return; }
    setInfo(`Procurando ${username} no X3…`);
    let alive = true;
    void x3.customers(token, { page: 1, username, serverId: "" }).then((r) => {
      const c = r.customers.filter(isOwnCustomer).find((x) => x.username === username);
      if (!alive) return;
      if (c) { setCustomer(c); setInfo(""); void x3.servers(token).then(setServers); }
      else setInfo(`O usuário ${username} não foi encontrado nos seus clientes do X3.`);
    }).catch((e: Error) => alive && setInfo(`Não consegui falar com o X3: ${e.message}`));
    return () => { alive = false; };
  }, [owner, token, username]);
  useEffect(() => {
    setPkg(""); setPackages([]);
    if (!to) return;
    const s = servers.find((x) => x.id === to);
    if (s?.packages.length) setPackages(s.packages); else void x3.packages(token, to).then(setPackages);
  }, [to, servers, token]);

  if (!owner) return null;
  if (!customer) return (
    <div className="space-y-1 rounded-xl border bg-muted/40 p-3">
      <div className="text-sm font-bold">Painel X3 · trocar servidor</div>
      <div className="text-xs text-muted-foreground">{info}</div>
      {token && username && info.includes("não foi encontrado") && (
        <><div className="pt-1 text-sm font-bold">Migrar esta lista para o X3</div>
        <X3ImportMigration token={token} urls={url} contact={contact} onDone={(m3u, name) => { if (m3u) { onMigrated(m3u, name); toast.success("Nova lista preenchida. Clique em Salvar para enviar à TV."); } else toast.info("Migrado. Cole a nova lista do X3 e salve."); }} /></>
      )}
    </div>
  );
  const migrate = async () => {
    setBusy(true);
    try {
      const reply = await x3.migrate(token, customer.id, to, pkg);
      const m3u = await newM3uAfterMigration(token, customer.id, reply);
      const dns = m3u ? dnsOf(m3u) : null;
      const name = servers.find((s) => s.id === to)?.name ?? "";
      if (!dns) { toast.warning("Migrado no X3, mas a nova lista não veio. Cole o link manualmente."); return; }
      const u = new URL(url);
      onMigrated(m3u && userOf(m3u) === username ? m3u : `${dns}${u.pathname}${u.search}`, name);
      toast.success(`Migrado para ${name}. Clique em Salvar para enviar à TV.`);
    } catch (e) { toast.error("Migração no X3 falhou", { description: (e as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
      <div className="text-sm font-bold">Painel X3 · trocar servidor</div>
      <div className="text-xs text-muted-foreground">Cliente {customer.username}{customer.server ? ` · atual: ${customer.server}` : ""}</div>
      <select className={sel} value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Novo servidor…</option>{servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select className={sel} value={pkg} onChange={(e) => setPkg(e.target.value)} disabled={!to}>
        <option value="">Plano…</option>{packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <Button type="button" size="sm" className="w-full" disabled={busy || !to || !pkg} onClick={migrate}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />} Migrar no X3
      </Button>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Globe, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { usePlan } from "@/hooks/use-trial";
import { dnsLimitError } from "@/lib/license-plans";
import { dnsOf } from "@/lib/dns";
import { OWN_DNS_KEY, type OwnDns } from "@/lib/own-dns";

export const Route = createFileRoute("/_authenticated/dns-propria")({
  head: () => ({
    meta: [
      { title: "DNS Própria — UpLIST" },
      { name: "description", content: "Salve suas DNS próprias por servidor para usar na troca de DNS." },
      { property: "og:title", content: "DNS Própria — UpLIST" },
      { property: "og:description", content: "Guarde suas DNS próprias e use em um clique." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OwnDnsPage,
});

function OwnDnsPage() {
  const [items, setItems, ready] = useCloudStore<OwnDns[]>(OWN_DNS_KEY, []);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<OwnDns | null>(null);
  const [saving, setSaving] = useState(false);

  const saveEdit = async () => {
    if (!ready || !editing || saving) return;
    const d = dnsOf(editing.url);
    if (!editing.name.trim() || !d) { toast.error("Informe o servidor e uma DNS válida"); return; }
    if (items.some((i) => i.id !== editing.id && dnsOf(i.url) === d)) { toast.error("Essa DNS já está salva"); return; }
    if (!items.some((i) => i.id === editing.id)) { toast.error("Essa DNS não está mais disponível"); return; }
    setSaving(true);
    try {
      const saved = await setItems((all) => all.map((i) => i.id === editing.id ? { ...i, name: editing.name.trim(), url: d } : i));
      if (!saved) return;
      setEditing(null);
      toast.success("DNS atualizada");
    } finally { setSaving(false); }
  };

  const plan = usePlan();
  const add = () => {
    if (!ready) return;
    const lim = dnsLimitError(items.length, plan);
    if (lim) { toast.error("Limite do plano atingido", { description: lim }); return; }
    const d = dnsOf(url);
    if (!name.trim() || !d) { toast.error("Informe o servidor e uma DNS válida"); return; }
    if (items.some((i) => dnsOf(i.url) === d)) { toast.error("Essa DNS já está salva"); return; }
    setItems((all) => [...all, { id: crypto.randomUUID(), name: name.trim(), url: d }]);
    setName(""); setUrl("");
    toast.success("DNS salva");
  };

  return (
    <div className="w-full space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Globe className="h-6 w-6 text-primary" /> DNS Própria</h1>
        <p className="text-sm text-muted-foreground">Salve suas DNS por servidor. Elas aparecem para escolher na Troca de DNS.</p>
      </div>
      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <label className="space-y-1 text-sm font-semibold">Servidor
          <Input disabled={!ready} placeholder="Ex: Orion" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm font-semibold">DNS
          <Input disabled={!ready} placeholder="http://minhadns.com" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        </label>
        <Button disabled={!ready} onClick={add}><Plus className="mr-1 h-4 w-4" /> Salvar</Button>
      </div>
      <div className="divide-y rounded-2xl border bg-card">
        {items.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">{ready ? "Nenhuma DNS salva ainda." : "Carregando DNS…"}</div>}
        {items.map((i) => (
          <div key={i.id} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <div className="break-words font-bold">{i.name}</div>
              <div className="break-all text-xs text-muted-foreground">{i.url}</div>
            </div>
            <Button size="icon" variant="ghost" aria-label="Copiar DNS" onClick={() => { navigator.clipboard.writeText(i.url); toast.success("DNS copiada"); }}><Copy className="h-4 w-4" /></Button>
            <Button disabled={!ready} size="icon" variant="ghost" aria-label={`Editar DNS ${i.name}`} title="Editar DNS" onClick={() => setEditing({ ...i })}><Pencil className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" aria-label="Excluir DNS" onClick={() => setItems((all) => all.filter((x) => x.id !== i.id))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        ))}
      </div>
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open && !saving) setEditing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar DNS própria</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void saveEdit(); }}>
            <label className="block space-y-1 text-sm font-semibold">Servidor
              <Input disabled={saving || !ready} value={editing?.name ?? ""} onChange={(e) => setEditing((item) => item ? { ...item, name: e.target.value } : null)} />
            </label>
            <label className="block space-y-1 text-sm font-semibold">DNS
              <Input disabled={saving || !ready} value={editing?.url ?? ""} onChange={(e) => setEditing((item) => item ? { ...item, url: e.target.value } : null)} />
            </label>
            <DialogFooter>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" disabled={saving || !ready}>{saving ? "Salvando…" : "Salvar alterações"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { DEFAULT_MESSAGES, MESSAGE_STORE_KEY, messageOptions, messageOptionsSchema } from "@/lib/whatsapp-messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export function WhatsappMessageSettings() {
  const [stored, update, ready] = useCloudStore(MESSAGE_STORE_KEY, DEFAULT_MESSAGES);
  const [draft, setDraft] = useState<typeof DEFAULT_MESSAGES | null>(null);
  const rows = draft ?? messageOptions(stored);
  return <section className="space-y-4 border-b pb-5">
    <h3 className="font-bold">Mensagens do WhatsApp</h3>
    <p className="text-xs text-muted-foreground">Campos disponíveis: {"{nome}"}, {"{plano}"}, {"{vencimento}"}</p>
    <div className="grid gap-4 sm:grid-cols-2">{rows.map((row, index) => <div key={row.id} className="min-w-0 space-y-2">
      <div className="flex items-center gap-2"><Label htmlFor={`message-title-${row.id}`} className="sr-only">Nome da mensagem</Label><Input id={`message-title-${row.id}`} value={row.title} disabled={!ready} onChange={(e) => setDraft(rows.map((r, i) => i === index ? { ...r, title: e.target.value } : r))} /><Button variant="ghost" size="icon" title="Excluir mensagem" aria-label={`Excluir mensagem ${row.title}`} disabled={!ready || rows.length === 1} onClick={() => setDraft(rows.filter((r) => r.id !== row.id))}><Trash2 className="h-4 w-4" /></Button></div>
      <Label htmlFor={`message-text-${row.id}`} className="sr-only">Texto de {row.title}</Label><Textarea id={`message-text-${row.id}`} className="min-h-32" value={row.text} disabled={!ready} onChange={(e) => setDraft(rows.map((r, i) => i === index ? { ...r, text: e.target.value } : r))} />
    </div>)}</div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!ready} onClick={() => setDraft([...rows, { id: crypto.randomUUID(), title: "Nova mensagem", text: "Olá, {nome}!" }])}><Plus />Nova mensagem</Button><Button disabled={!ready || !draft || !messageOptionsSchema.safeParse(rows).success} onClick={() => { void update(rows); setDraft(null); }}><Save />Salvar mensagens</Button></div>
  </section>;
}
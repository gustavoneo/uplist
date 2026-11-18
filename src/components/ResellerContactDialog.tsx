import { useRef, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatPhone } from "@/lib/iptv";
import { resellerContactInput, type ResellerContact } from "@/lib/reseller-contact";

export function ResellerContactDialog({ contact, title, onClose, onSave }: {
  contact: ResellerContact; title: string; onClose: () => void;
  onSave: (data: { id: string; name: string; phone: string }) => Promise<unknown>;
}) {
  const [name, setName] = useState(contact.name ?? "");
  const [phone, setPhone] = useState(formatPhone(contact.phone ?? ""));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return <Dialog open onOpenChange={(open) => { if (!open && !lock.current) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{contact.email ?? "Dados de contato"}</DialogDescription></DialogHeader>
    <form id="reseller-contact-form" className="space-y-4" onSubmit={async (event) => {
      event.preventDefault();
      if (lock.current) return;
      const parsed = resellerContactInput.safeParse({ id: contact.id, name, phone });
      if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Confira os dados."); return; }
      lock.current = true; setBusy(true);
      try { await onSave(parsed.data); toast.success("Dados atualizados."); onClose(); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar os dados."); }
      finally { lock.current = false; setBusy(false); }
    }}>
      <div><label htmlFor="contact-name" className="mb-2 block text-sm font-medium">Nome</label><Input id="contact-name" autoComplete="name" required maxLength={120} disabled={busy} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <div><label htmlFor="contact-phone" className="mb-2 block text-sm font-medium">Telefone</label><Input id="contact-phone" type="tel" autoComplete="tel-national" required disabled={busy} value={phone} onChange={(event) => setPhone(formatPhone(event.target.value))} /></div>
    </form>
    <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button form="reseller-contact-form" type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{busy ? "Salvando…" : "Salvar alterações"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
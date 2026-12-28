import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { useState } from "react";
import { REMINDER_LABEL, reminderKind } from "@/lib/billing-reminders";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { DEFAULT_MESSAGES, MESSAGE_STORE_KEY, clientMessageLink, fillMessage, initialMessage, messageOptions, type MessageClient } from "@/lib/whatsapp-messages";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useRenewalsEnabled } from "./RenewalsAvailability";
import { useServerFn } from "@tanstack/react-start";
import { admitRenewal } from "@/lib/renewals.functions";

/** Opens the client's registered WhatsApp with a ready reminder (1 day left, due today, expired). */
export function BillingReminderButton({ account, compact = false }: { account: MessageClient; compact?: boolean }) {
  const enabled = useRenewalsEnabled();
  const admit = useServerFn(admitRenewal);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState("general");
  const [stored, , , load] = useCloudStore(MESSAGE_STORE_KEY, DEFAULT_MESSAGES, { loadOnMount: false });
  const kind = reminderKind(account.validUntil);
  const options = messageOptions(stored);
  const href = clientMessageLink(account, text);
  const validPhone = clientMessageLink(account, "");
  const label = kind ? `Cobrar · ${REMINDER_LABEL[kind]}` : "WhatsApp";
  const start = async () => {
    try {
      await admit();
      const saved = messageOptions(await load());
      setText(initialMessage(account, kind, saved));
      setSelected(saved.some((o) => o.id === (kind ?? "general")) ? kind ?? "general" : saved[0]?.id ?? "general");
      setOpen(true);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível carregar suas mensagens. Tente novamente."); }
  };
  return <>
    <Button size="sm" variant="outline" disabled={!validPhone || !enabled} className="border-whatsapp/50 text-foreground hover:bg-whatsapp/10" title={validPhone ? label : "Cliente sem WhatsApp cadastrado"} onClick={() => void start()}><WhatsAppIcon className="h-4 w-4 text-whatsapp" />{compact && kind ? REMINDER_LABEL[kind] : "WhatsApp"}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Mensagem para {account.name || "cliente"}</DialogTitle></DialogHeader>
      <div className="space-y-2"><Label>Mensagem</Label><Select value={selected} onValueChange={(id) => { setSelected(id); const option = options.find((o) => o.id === id); if (option) setText(fillMessage(option.text, account)); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.map((o) => <SelectItem key={o.id} value={o.id}>{o.title}</SelectItem>)}</SelectContent></Select></div>
      <Textarea aria-label="Texto da mensagem" className="min-h-40" value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-xs font-medium text-muted-foreground">{account.phone}</p>
      <DialogFooter>{enabled && href && text.trim() ? <Button onClick={async () => { const tab = window.open("", "_blank"); if (tab) tab.opener = null; try { await admit(); if (tab) tab.location.href = href; else window.location.assign(href); } catch (error) { tab?.close(); toast.error(error instanceof Error ? error.message : "Não foi possível enviar o lembrete."); } }}><WhatsAppIcon className="h-4 w-4" />Abrir WhatsApp</Button> : <Button disabled>Abrir WhatsApp</Button>}</DialogFooter>
    </DialogContent></Dialog>
  </>;
}

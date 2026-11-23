import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { REMINDER_LABEL, reminderKind, reminderLink } from "@/lib/billing-reminders";

/** Opens the client's registered WhatsApp with a ready reminder (1 day left, due today, expired). */
export function BillingReminderButton({ account, compact = false }: { account: { name?: string | null; phone?: string | null; validUntil: string | null; status: string }; compact?: boolean }) {
  if (account.status === "pending" || account.status === "suspended") return null;
  const kind = reminderKind(account.validUntil);
  if (!kind) return null;
  const href = reminderLink(account.phone, kind, account.name, account.status === "trial" || (account as { trialOnly?: boolean }).trialOnly === true);
  const label = `Cobrar · ${REMINDER_LABEL[kind]}`;
  if (!href) return <span className="text-xs text-muted-foreground" title="Cliente sem WhatsApp cadastrado">Sem WhatsApp</span>;
  return <Button asChild size="sm" variant="outline" className="border-whatsapp/50 text-foreground hover:bg-whatsapp/10" title={label}>
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}><WhatsAppIcon className="h-4 w-4 text-whatsapp" />{compact ? REMINDER_LABEL[kind] : label}</a>
  </Button>;
}

import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { SUPPORT_WHATSAPP_URL } from "@/lib/support";

export function SupportWhatsApp() {
  return (
    <Button asChild variant="ghost" size="icon" className="fixed bottom-4 right-4 z-40 h-12 w-12 rounded-full border border-border bg-background text-whatsapp shadow-lg hover:bg-muted hover:text-whatsapp [&_svg]:size-7">
      <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Chamar suporte no WhatsApp" title="Chamar suporte no WhatsApp">
        <WhatsAppIcon />
      </a>
    </Button>
  );
}
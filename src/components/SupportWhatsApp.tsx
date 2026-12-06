import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { SUPPORT_WHATSAPP_URL } from "@/lib/support";

export function SupportWhatsApp({ variant = "floating" }: { variant?: "floating" | "menu" }) {
  const menu = variant === "menu";
  return (
    <Button asChild variant="ghost" size={menu ? "default" : "icon"} className={menu ? "h-10 w-full shrink-0 justify-start px-3 text-whatsapp hover:text-whatsapp md:hidden" : "fixed bottom-4 right-4 z-40 hidden h-12 w-12 rounded-full border border-border bg-background text-whatsapp shadow-lg hover:bg-muted hover:text-whatsapp md:inline-flex [&_svg]:size-7"}>
      <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Chamar suporte no WhatsApp" title="Chamar suporte no WhatsApp">
        <WhatsAppIcon />
        {menu && <span>Suporte</span>}
      </a>
    </Button>
  );
}
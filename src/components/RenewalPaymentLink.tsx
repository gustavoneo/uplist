import type { ReactNode } from "react";
import { toast } from "sonner";
import { RENEWALS_DISABLED } from "@/lib/license";
import { useOpenSubscription } from "@/hooks/use-trial";
import { useRenewalsEnabled } from "./RenewalsAvailability";

/**
 * In-app subscription renewal button.
 * Opens the local "Minha Assinatura" dialog (FastDePix Pix checkout) without leaving the app.
 */
export function RenewalPaymentLink({
  children,
  className,
  onClick,
}: {
  href?: string | null;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const enabled = useRenewalsEnabled();
  const openSubscription = useOpenSubscription();

  if (!enabled) {
    return (
      <span aria-disabled="true" title={RENEWALS_DISABLED} className={className}>
        {children}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (onClick) {
          onClick();
          return;
        }
        if (openSubscription) {
          openSubscription();
        } else {
          toast.info("Abra 'Minha Assinatura' no menu para renovar pelo Pix.");
        }
      }}
    >
      {children}
    </button>
  );
}
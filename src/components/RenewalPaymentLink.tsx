import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { admitRenewal } from "@/lib/renewals.functions";
import { RENEWALS_DISABLED } from "@/lib/license";
import { useRenewalsEnabled } from "./RenewalsAvailability";

/** Existing Central destination, admitted by the server before opening checkout. */
export function RenewalPaymentLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const enabled = useRenewalsEnabled();
  const admit = useServerFn(admitRenewal);
  if (!enabled) return <span aria-disabled="true" title={RENEWALS_DISABLED} className={className}>{children}</span>;
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer" onClick={async (event) => {
    event.preventDefault();
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try { await admit(); if (tab) tab.location.href = href; else window.location.assign(href); }
    catch (error) { tab?.close(); toast.error(error instanceof Error ? error.message : RENEWALS_DISABLED); }
  }}>{children}</a>;
}
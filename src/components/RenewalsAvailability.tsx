import { createContext, useContext } from "react";
import { RENEWALS_NOTICE } from "@/lib/license";

export const RenewalsContext = createContext(true);
export const useRenewalsEnabled = () => useContext(RenewalsContext);

export function RenewalsNotice({ enabled }: { enabled: boolean }) {
  return enabled ? null : <div role="status" className="sticky top-0 z-40 border-b-2 border-destructive/40 bg-background px-4 py-3 text-sm font-bold text-destructive">{RENEWALS_NOTICE}</div>;
}
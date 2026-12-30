import { createContext, useContext } from "react";
import { PLANS, type PlanLimits } from "@/lib/license-plans";
import type { LicenseState } from "@/lib/license";

export const TrialContext = createContext<{
  trial: boolean;
  token: string | null;
  plan: PlanLimits;
  model?: LicenseState["model"];
  masterContact?: string | null;
  openSubscription?: () => void;
}>({
  trial: false,
  token: null,
  plan: PLANS.legacy,
});

export const useIsTrial = () => useContext(TrialContext).trial;
export const useLicenseToken = () => useContext(TrialContext).token;
export const usePlan = () => useContext(TrialContext).plan;
export const useOpenSubscription = () => useContext(TrialContext).openSubscription;

export const useCommercialAccount = () => {
  const { model, masterContact } = useContext(TrialContext);
  return {
    commercial: model === "commercial_reseller" || model === "commercial_master",
    masterContact: masterContact ?? null,
  };
};

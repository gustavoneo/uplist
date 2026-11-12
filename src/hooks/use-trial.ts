import { createContext, useContext } from "react";
import { PLANS, type PlanLimits } from "@/lib/license-plans";
export const TrialContext = createContext<{ trial: boolean; token: string | null; plan: PlanLimits }>({ trial: false, token: null, plan: PLANS.legacy });
export const useIsTrial = () => useContext(TrialContext).trial;
export const useLicenseToken = () => useContext(TrialContext).token;
export const usePlan = () => useContext(TrialContext).plan;

import { createContext, useContext } from "react";
export const TrialContext = createContext<{ trial: boolean; token: string | null }>({ trial: false, token: null });
export const useIsTrial = () => useContext(TrialContext).trial;
export const useLicenseToken = () => useContext(TrialContext).token;

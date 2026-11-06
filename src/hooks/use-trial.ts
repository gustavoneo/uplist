import { createContext, useContext } from "react";
export const TrialContext = createContext(false);
export const useIsTrial = () => useContext(TrialContext);

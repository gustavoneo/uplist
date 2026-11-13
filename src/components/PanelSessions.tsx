import { createContext, useContext, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { SigmaSession } from "@/lib/sigma-browser";

const Context = createContext<{
  sessions: Record<string, SigmaSession>;
  setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>>;
} | null>(null);

export function PanelSessions({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Record<string, SigmaSession>>({});
  return <Context.Provider value={{ sessions, setSessions }}>{children}</Context.Provider>;
}
export function usePanelSessions() {
  const value = useContext(Context);
  if (!value) throw new Error("Sessões de painéis indisponíveis.");
  return value;
}
import { createContext, useContext, useEffect, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { SigmaSession } from "@/lib/sigma-browser";
import { readPanelSessions, writePanelSessions } from "@/lib/panel-session-storage";
import { toast } from "sonner";

const Context = createContext<{
  sessions: Record<string, SigmaSession>;
  setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>>;
} | null>(null);

export function PanelSessions({ userId, children }: { userId: string; children: ReactNode }) {
  const [sessions, setSessions] = useState<Record<string, SigmaSession>>({});
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try { setSessions(readPanelSessions(window.localStorage, userId)); }
    catch { setSessions({}); }
    setRestored(true);
  }, [userId]);
  useEffect(() => {
    if (!restored) return;
    try { writePanelSessions(window.localStorage, userId, sessions); }
    catch { toast.error("Não foi possível salvar a conexão neste navegador."); }
  }, [sessions, restored, userId]);
  if (!restored) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  return <Context.Provider value={{ sessions, setSessions }}>{children}</Context.Provider>;
}
export function usePanelSessions() {
  const value = useContext(Context);
  if (!value) throw new Error("Sessões de painéis indisponíveis.");
  return value;
}
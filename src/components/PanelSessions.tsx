import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { SigmaSession } from "@/lib/sigma-browser";
import { panelSessionStorageKey, readPanelSessions, writePanelSessions } from "@/lib/panel-session-storage";
import { toast } from "sonner";

const Context = createContext<{
  sessions: Record<string, SigmaSession>;
  setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>>;
} | null>(null);

export function PanelSessions({ userId, children }: { userId: string; children: ReactNode }) {
  return <AccountPanelSessions key={userId} userId={userId}>{children}</AccountPanelSessions>;
}

function AccountPanelSessions({ userId, children }: { userId: string; children: ReactNode }) {
  const [sessions, updateSessions] = useState<Record<string, SigmaSession>>({});
  const current = useRef<Record<string, SigmaSession>>({});
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const restore = () => {
      current.current = readPanelSessions(window.localStorage, userId);
      updateSessions(current.current);
    };
    restore();
    setRestored(true);
    const sync = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && (event.key === panelSessionStorageKey(userId) || event.key === null)) restore();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [userId]);
  const setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>> = useCallback((action) => {
    // Read the latest shared browser value before merging so another tab's login is retained.
    let previous = current.current;
    try { previous = readPanelSessions(window.localStorage, userId); } catch { /* keep in-memory session */ }
    const next = typeof action === "function" ? action(previous) : action;
    current.current = next;
    try { writePanelSessions(window.localStorage, userId, next); }
    catch { toast.error("Não foi possível salvar a conexão neste navegador."); }
    updateSessions(next);
  }, [userId]);
  if (!restored) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  return <Context.Provider value={{ sessions, setSessions }}>{children}</Context.Provider>;
}
export function usePanelSessions() {
  const value = useContext(Context);
  if (!value) throw new Error("Sessões de painéis indisponíveis.");
  return value;
}
import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode, type Dispatch, type SetStateAction } from "react";
import type { SigmaSession } from "@/lib/sigma-browser";
import { panelSessionStorageKey, readPanelSessions, writePanelSessions } from "@/lib/panel-session-storage";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getSavedSigmaConnections } from "@/lib/panels.functions";

const Context = createContext<{
  sessions: Record<string, SigmaSession>;
  setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>>;
} | null>(null);

export function PanelSessions({ userId, children, allowed = true }: { userId: string; children: ReactNode; allowed?: boolean }) {
  return <AccountPanelSessions key={userId} userId={userId} allowed={allowed}>{children}</AccountPanelSessions>;
}

function AccountPanelSessions({ userId, children, allowed }: { userId: string; children: ReactNode; allowed: boolean }) {
  const readSaved = useServerFn(getSavedSigmaConnections);
  const revision = useRef(0);
  const [sessions, updateSessions] = useState<Record<string, SigmaSession>>({});
  const current = useRef<Record<string, SigmaSession>>({});
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    let active = true;
    const restore = () => {
      current.current = readPanelSessions(window.localStorage, userId);
      updateSessions(current.current);
    };
    restore();
    const recover = async () => {
      const version = revision.current;
      try {
        if (!allowed) return;
        const saved = await readSaved();
        if (!active || version !== revision.current) return;
        const next = { ...readPanelSessions(window.localStorage, userId) };
        for (const id of saved.connectionIds) delete next[id];
        Object.assign(next, saved.sessions);
        current.current = next;
        updateSessions(next);
        writePanelSessions(window.localStorage, userId, next);
      } catch {
        if (active && allowed) toast.error("Não foi possível recuperar as conexões Sigma da conta. A conexão deste navegador foi mantida.");
      } finally { if (active) setRestored(true); }
    };
    void recover();
    const sync = (event: StorageEvent) => {
      if (event.storageArea === window.localStorage && (event.key === panelSessionStorageKey(userId) || event.key === null)) { revision.current++; restore(); }
    };
    window.addEventListener("storage", sync);
    const focus = () => { void recover(); };
    window.addEventListener("focus", focus);
    return () => { active = false; window.removeEventListener("storage", sync); window.removeEventListener("focus", focus); };
  }, [userId, allowed, readSaved]);
  const setSessions: Dispatch<SetStateAction<Record<string, SigmaSession>>> = useCallback((action) => {
    revision.current++;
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
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPanelConnection, prepareSigmaConnection, prepareKofficeConnection } from "@/lib/panels.functions";
import { beginPanelSync, finishPanelSync, syncPanelAccount } from "@/lib/panel-sync.functions";
import { syncRemainingSeconds } from "@/lib/panel-sync";
import { readKofficeAccount } from "@/lib/koffice-browser";
import { readSigma, readSigmaAccount } from "@/lib/sigma-browser";
import { PANEL_SYNC_INTERVAL_MS, recoverPanelConnection, type PanelHealth } from "@/lib/panel-recovery";
import { usePanelSessions } from "./PanelSessions";

const Context = createContext<{ health: Record<string, PanelHealth>; remaining: Record<string, number>; refresh: (id: string) => Promise<void>; paused: Record<string, boolean>; togglePause: (id: string) => void }>({ health: {}, remaining: {}, refresh: async () => {}, paused: {}, togglePause: () => {} });
export const usePanelRecovery = () => useContext(Context);

export function PanelConnectionRecovery({ userId, allowed, children }: { userId: string; allowed: boolean; children: ReactNode }) {
  const { sessions, setSessions } = usePanelSessions();
  const readConnections = useServerFn(getPanelConnection);
  const prepare = useServerFn(prepareSigmaConnection);
  const beginSync = useServerFn(beginPanelSync);
  const finishSync = useServerFn(finishPanelSync);
  const accountSync = useServerFn(syncPanelAccount);
  const prepareOffice = useServerFn(prepareKofficeConnection);
  const connections = useQuery({ queryKey: ["panel-connection", userId], queryFn: () => readConnections(), enabled: allowed });
  const [health, setHealth] = useState<Record<string, PanelHealth>>({});
  const attempts = useRef(new Map<string, Promise<PanelHealth>>());
  const inFlight = useRef(new Set<string>());
  const nextSync = useRef(new Map<string, string>());
  const [now, setNow] = useState(Date.now());
  const [paused, setPaused] = useState<Record<string, boolean>>({});
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const latest = useRef({ sessions, servers: connections.data, allowed });
  latest.current = { sessions, servers: connections.data, allowed };
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const check = useCallback(async (id: string, force = false) => {
    const server = latest.current.servers?.find((row) => row.id === id);
    if (!server || !latest.current.allowed) return;
    const session = latest.current.sessions[id];
    if (!session && !server.connected_at) return;
    if (inFlight.current.has(id)) return;
    if (syncRemainingSeconds(nextSync.current.get(id)) > 0) return;
    const fingerprint = session?.token ?? server.connected_at;
    const key = JSON.stringify([id, server.engine, server.panel_url, fingerprint]);
    let pending = attempts.current.get(key);
    if (!pending || force) {
      // All saved connections share one sequential startup queue in this mounted browser provider.
      const preceding = Array.from(attempts.current.values());
      pending = Promise.allSettled(preceding).then(async (): Promise<PanelHealth> => {
        try {
          if (server.engine === "progestor" || server.engine === "warez") return await accountSync({ data: { connectionId: id } });
          const claim = await beginSync({ data: { connectionId: id } });
          if (claim.nextSyncAt) nextSync.current.set(id, claim.nextSyncAt);
          if (!claim.allowed) return { ...(claim.health ?? { status: "unavailable", message: "Sincronização em andamento. Aguarde o contador." }), nextSyncAt: claim.nextSyncAt };
          const result = await recoverPanelConnection(server, session, {
            prepare: (connectionId) => prepare({ data: { connectionId } }),
            account: readSigmaAccount,
            sigma: (origin, token) => readSigma(origin, token, 1, ""),
            progestor: async (connectionId) => {
              const authorized = await prepareOffice({ data: { connectionId } });
              if (!authorized.session) throw new Error("Conecte sua conta novamente.");
              return readKofficeAccount(authorized.session);
            },
          });
          if (claim.claimId) await finishSync({ data: { connectionId: id, claimId: claim.claimId, health: result } });
          return { ...result, nextSyncAt: claim.nextSyncAt };
        } catch (error) {
          // If the lock cannot be read, fail closed locally instead of polling every second.
          if (!nextSync.current.get(id) || syncRemainingSeconds(nextSync.current.get(id)) === 0)
            nextSync.current.set(id, new Date(Date.now() + PANEL_SYNC_INTERVAL_MS).toISOString());
          return { status: "unavailable", message: error instanceof Error ? error.message : "Não foi possível sincronizar.", nextSyncAt: nextSync.current.get(id) };
        }
      });
      attempts.current.set(key, pending);
    }
    setHealth((previous) => ({ ...previous, [id]: { ...previous[id], status: "checking" } }));
    inFlight.current.add(id);
    const result = await pending;
    inFlight.current.delete(id);
    if (result.nextSyncAt) nextSync.current.set(id, result.nextSyncAt);
    const currentServer = latest.current.servers?.find((row) => row.id === id);
    if (!mounted.current || !latest.current.allowed || !currentServer || currentServer.panel_url !== server.panel_url || (latest.current.sessions[id]?.token ?? currentServer.connected_at) !== fingerprint) return;
    setHealth((previous) => ({ ...previous, [id]: result }));
    if (result.status === "expired" && session) {
      setSessions((previous) => {
        if (previous[id]?.token !== session.token) return previous;
        const next = { ...previous }; delete next[id]; return next;
      });
    }
  }, [prepare, beginSync, finishSync, accountSync, prepareOffice, setSessions]);

  useEffect(() => {
    if (!allowed) return;
    for (const server of connections.data ?? []) {
      if (sessions[server.id] || server.connected_at) void check(server.id);
    }
  }, [allowed, connections.data, sessions, check]);
  useEffect(() => {
    if (!allowed) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      for (const server of latest.current.servers ?? []) {
        if (pausedRef.current[server.id] || syncRemainingSeconds(nextSync.current.get(server.id)) > 0) continue;
        void check(server.id, true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [allowed, check]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = Object.fromEntries(Array.from(nextSync.current, ([id, end]) => [id, syncRemainingSeconds(end, now)]));
  return <Context.Provider value={{ health, remaining, refresh: (id) => check(id, true), paused, togglePause: (id) => setPaused((previous) => ({ ...previous, [id]: !previous[id] })) }}>{children}</Context.Provider>;
}
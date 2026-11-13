import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPanelConnection, getPanelCustomers, prepareSigmaConnection } from "@/lib/panels.functions";
import { readSigma, readSigmaAccount } from "@/lib/sigma-browser";
import { recoverPanelConnection, type PanelHealth } from "@/lib/panel-recovery";
import { usePanelSessions } from "./PanelSessions";

const Context = createContext<{ health: Record<string, PanelHealth>; refresh: (id: string) => Promise<void> }>({ health: {}, refresh: async () => {} });
export const usePanelRecovery = () => useContext(Context);

export function PanelConnectionRecovery({ userId, allowed, children }: { userId: string; allowed: boolean; children: ReactNode }) {
  const { sessions, setSessions } = usePanelSessions();
  const readConnections = useServerFn(getPanelConnection);
  const prepare = useServerFn(prepareSigmaConnection);
  const customers = useServerFn(getPanelCustomers);
  const connections = useQuery({ queryKey: ["panel-connection", userId], queryFn: () => readConnections(), enabled: allowed });
  const [health, setHealth] = useState<Record<string, PanelHealth>>({});
  const attempts = useRef(new Map<string, Promise<PanelHealth>>());
  const latest = useRef({ sessions, servers: connections.data, allowed });
  latest.current = { sessions, servers: connections.data, allowed };
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const check = useCallback(async (id: string, force = false) => {
    const server = latest.current.servers?.find((row) => row.id === id);
    if (!server || !latest.current.allowed) return;
    const session = latest.current.sessions[id];
    if (!session && !server.connected_at) return;
    const fingerprint = session?.token ?? server.connected_at;
    const key = JSON.stringify([id, server.engine, server.panel_url, fingerprint]);
    let pending = attempts.current.get(key);
    if (!pending || force) {
      // All saved connections share one sequential startup queue in this mounted browser provider.
      const preceding = Array.from(attempts.current.values());
      pending = Promise.allSettled(preceding).then(() => recoverPanelConnection(server, session, {
        prepare: (connectionId) => prepare({ data: { connectionId } }),
        account: readSigmaAccount,
        sigma: (origin, token) => readSigma(origin, token, 1, ""),
        progestor: (connectionId) => customers({ data: { connectionId, page: 1, search: "" } }),
      }));
      attempts.current.set(key, pending);
    }
    setHealth((previous) => ({ ...previous, [id]: { ...previous[id], status: "checking" } }));
    const result = await pending;
    const currentServer = latest.current.servers?.find((row) => row.id === id);
    if (!mounted.current || !latest.current.allowed || !currentServer || currentServer.panel_url !== server.panel_url || (latest.current.sessions[id]?.token ?? currentServer.connected_at) !== fingerprint) return;
    setHealth((previous) => ({ ...previous, [id]: result }));
    if (result.status === "expired" && session) {
      setSessions((previous) => {
        if (previous[id]?.token !== session.token) return previous;
        const next = { ...previous }; delete next[id]; return next;
      });
    }
  }, [prepare, customers, setSessions]);

  useEffect(() => {
    if (!allowed) return;
    for (const server of connections.data ?? []) {
      if (sessions[server.id] || server.connected_at) void check(server.id);
    }
  }, [allowed, connections.data, sessions, check]);
  return <Context.Provider value={{ health, refresh: (id) => check(id, true) }}>{children}</Context.Provider>;
}
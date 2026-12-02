import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { loadClientsRelational } from "@/lib/relational-sync";
import { diffClients } from "@/lib/client-changes";
import { applyClientChanges } from "@/lib/client-changes.functions";
import { OWN_DNS_KEY, type OwnDns } from "@/lib/own-dns";
import { loadOwnDnsRelational, syncOwnDnsRelational } from "@/lib/own-dns-relational";

/** Per-account saved state (same API as useLocalStore). Each user only sees their own data. */
export function useCloudStore<T>(key: string, initial: T, options: { loadOnMount?: boolean } = {}) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const userRef = useRef<string | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dnsRelational = useRef(false);
  const dnsWrites = useRef<Promise<void>>(Promise.resolve());
  const loaded = useRef<Promise<T> | null>(null);
  const mounted = useRef(true);
  const current = useRef(initial);
  const clientWrites = useRef<Promise<boolean>>(Promise.resolve(true));
  const loadOnMount = options.loadOnMount !== false;

  const load = useCallback(() => {
    if (loaded.current) return loaded.current;
    const read = async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      userRef.current = uid;
      if (uid) {
        if (key === OWN_DNS_KEY) {
          try {
            const dns = await loadOwnDnsRelational(uid);
            dnsRelational.current = dns !== null;
            if (dns !== null) {
              if (mounted.current && !dirty.current) setValue(dns as unknown as T);
              if (mounted.current) setReady(true);
              return dns as unknown as T;
            }
          } catch {
            // Leave editing disabled when the authoritative read fails.
            throw new Error("Não foi possível carregar suas DNS. Recarregue a página.");
          }
        }
        if (key === CLIENTS_KEY) {
          const rel = await loadClientsRelational(uid);
          if (rel !== null) { if (mounted.current && !dirty.current) { current.current = rel as unknown as T; setValue(rel as unknown as T); } if (mounted.current) setReady(true); return rel as unknown as T; }
        }
        const { data, error } = await supabase.from("user_store").select("value").eq("user_id", uid).eq("key", key).maybeSingle();
        if (error) throw new Error(error.message);
        const result = data && data.value !== null ? data.value as T : initial;
        current.current = result;
        if (mounted.current && !dirty.current) setValue(result);
        if (mounted.current) setReady(true);
        return result;
      }
      if (mounted.current) setReady(true);
      return initial;
    };
    loaded.current = read().catch((error: unknown) => {
      loaded.current = null;
      throw error;
    });
    return loaded.current;
  }, [key]);

  useEffect(() => {
    mounted.current = true;
    if (loadOnMount) void load().catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Não foi possível carregar sua conta."));
    return () => { mounted.current = false; };
  }, [load, loadOnMount]);

  // Keep other screens using the same key in sync (e.g. menu logo/colors).
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent).detail as { v: T; src: unknown; userId?: string }; if (d.userId && d.userId !== userRef.current) return; if (d.src !== timer) { current.current = d.v; setValue(d.v); } };
    window.addEventListener(`cloud-store:${key}`, on);
    return () => window.removeEventListener(`cloud-store:${key}`, on);
  }, [key]);

  const save = useCallback((v: T) => {
    const uid = userRef.current;
    if (!uid) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (key === OWN_DNS_KEY && Array.isArray(v)) {
        // Serialize snapshots so a slower earlier save cannot undo a newer deletion.
        dnsWrites.current = dnsWrites.current.catch(() => {}).then(async () => {
          if (dnsRelational.current) await syncOwnDnsRelational(uid, v as unknown as OwnDns[]);
          const { error } = await supabase.from("user_store").upsert({ user_id: uid, key, value: v as unknown as NonNullable<Database["public"]["Tables"]["user_store"]["Insert"]["value"]>, updated_at: new Date().toISOString() });
          if (error) throw error;
        }).catch((error: unknown) => {
          toast.error("Não foi possível salvar suas DNS", { description: error instanceof Error ? error.message : "Recarregue a página e tente novamente." });
        });
        return;
      }
      void supabase.from("user_store").upsert({ user_id: uid, key, value: v as unknown as NonNullable<Database["public"]["Tables"]["user_store"]["Insert"]["value"]>, updated_at: new Date().toISOString() })
        .then(({ error }) => { if (error) { toast.error("Não foi possível salvar na sua conta", { description: error.message }); return; }
        });
    }, 400);
  }, [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => {
    if ((key === OWN_DNS_KEY || key === CLIENTS_KEY) && !ready) return Promise.resolve(false);
    dirty.current = true;
    if (key === CLIENTS_KEY) {
      const before = current.current;
      const v = typeof next === "function" ? (next as (p: T) => T)(before) : next;
      const changes = diffClients(before as unknown as Client[], v as unknown as Client[]);
      if (!changes.length) return Promise.resolve(true);
      current.current = v;
      setValue(v);
      clientWrites.current = clientWrites.current.then(async (ok) => {
        if (!ok) return false;
        try {
          await applyClientChanges({ data: { changes } });
          window.dispatchEvent(new CustomEvent(`cloud-store:${key}`, { detail: { v: current.current, src: timer, userId: userRef.current } }));
          window.dispatchEvent(new CustomEvent("clients-saved", { detail: { userId: userRef.current } }));
          return true;
        } catch (error) {
          toast.error("Não foi possível salvar seus clientes", { description: error instanceof Error ? error.message : "Recarregue a página e tente novamente." });
          dirty.current = false;
          loaded.current = null;
          setReady(false);
          try { await load(); } catch { toast.error("Recarregue a página para conferir seus clientes."); }
          return false;
        }
      });
      const pending = clientWrites.current;
      void pending.then(() => { if (clientWrites.current === pending) clientWrites.current = Promise.resolve(true); });
      return pending;
    }
    setValue((prev) => {
      const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      current.current = v;
      save(v);
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(`cloud-store:${key}`, { detail: { v, src: timer } })));
      return v;
    });
    return Promise.resolve(true);
  }, [save, key, ready, load]);

  return [value, update, ready, load] as const;
}

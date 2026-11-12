import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { CLIENTS_KEY, type Client } from "@/lib/clients";
import { loadClientsRelational, syncClientsRelational } from "@/lib/relational-sync";

/** Per-account saved state (same API as useLocalStore). Each user only sees their own data. */
export function useCloudStore<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const userRef = useRef<string | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      userRef.current = uid;
      if (uid) {
        if (key === CLIENTS_KEY) {
          const rel = await loadClientsRelational(uid).catch(() => null);
          if (rel) { if (alive && !dirty.current) setValue(rel as unknown as T); if (alive) setReady(true); return; }
        }
        const { data } = await supabase.from("user_store").select("value").eq("user_id", uid).eq("key", key).maybeSingle();
        if (alive && !dirty.current && data && data.value !== null) setValue(data.value as T);
      }
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, [key]);

  // Keep other screens using the same key in sync (e.g. menu logo/colors).
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent).detail as { v: T; src: unknown }; if (d.src !== timer) setValue(d.v); };
    window.addEventListener(`cloud-store:${key}`, on);
    return () => window.removeEventListener(`cloud-store:${key}`, on);
  }, [key]);

  const save = useCallback((v: T) => {
    const uid = userRef.current;
    if (!uid) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void supabase.from("user_store").upsert({ user_id: uid, key, value: v as unknown as Json, updated_at: new Date().toISOString() })
        .then(({ error }) => { if (error) { toast.error("Não foi possível salvar na sua conta", { description: error.message }); return; }
          if (key === CLIENTS_KEY && Array.isArray(v)) void syncClientsRelational(uid, v as unknown as Client[]).catch((e) => console.warn("relational sync", e));
        });
    }, 400);
  }, [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => {
    dirty.current = true;
    setValue((prev) => {
      const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      save(v);
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(`cloud-store:${key}`, { detail: { v, src: timer } })));
      return v;
    });
  }, [save, key]);

  return [value, update, ready] as const;
}

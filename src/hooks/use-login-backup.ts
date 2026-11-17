import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { syncBackupNow } from "@/lib/backup.functions";

/** One attempt per admitted account entry, not per navigation or token refresh. */
export function useLoginBackup(userId: string, enabled: boolean) {
  const sync = useServerFn(syncBackupNow);
  const attemptedOwner = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || attemptedOwner.current === userId) return;
    attemptedOwner.current = userId;
    // The authenticated function collects only its caller's authoritative data
    // and records the outcome. Never block entry or automatically replay uploads.
    void sync().catch(() => {});
  }, [userId, enabled, sync]);
}
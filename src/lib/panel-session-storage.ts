import { z } from "zod";
import type { SigmaSession } from "./sigma-browser";

export const sigmaSessionSchema = z.object({
  token: z.string().min(1).max(16000).refine((value) => !/\s/.test(value)),
  balance: z.string().max(100),
  username: z.string().max(160).optional(),
});
const session = sigmaSessionSchema;
export const panelSessionStorageKey = (userId: string) => `uplist.panel-sessions.v1:${userId}`;

// Storage is accessed only by callers after hydration; passwords are never serialized.
export function readPanelSessions(storage: Pick<Storage, "getItem">, userId: string): Record<string, SigmaSession> {
  try {
    const raw: unknown = JSON.parse(storage.getItem(panelSessionStorageKey(userId)) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const entries: [string, SigmaSession][] = [];
    for (const [id, value] of Object.entries(raw)) {
      const parsed = session.safeParse(value);
      if (parsed.success) entries.push([id, parsed.data]);
    }
    return Object.fromEntries(entries);
  } catch { return {}; }
}

export function writePanelSessions(storage: Pick<Storage, "setItem" | "removeItem">, userId: string, sessions: Record<string, SigmaSession>) {
  const sanitized = Object.fromEntries(Object.entries(sessions).map(([id, value]) => [id, session.parse(value)]));
  const key = panelSessionStorageKey(userId);
  if (Object.keys(sanitized).length) storage.setItem(key, JSON.stringify(sanitized));
  else storage.removeItem(key);
}
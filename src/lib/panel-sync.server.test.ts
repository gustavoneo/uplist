import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), allowed: true, account: vi.fn(), open: vi.fn() }));
vi.mock("./feature-access", () => ({ assertAnyFeature: async () => { if (!m.allowed) throw new Error("Forbidden"); } }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from, rpc: m.rpc } }));
vi.mock("./panel-session.server", () => ({ openSession: m.open }));
vi.mock("./progestor.server", () => ({ readProgestorAccount: m.account }));
vi.mock("./progestor-recovery.server", () => ({ withProgestorRecovery: async (_c: unknown, _id: unknown, session: string, read: (s: string) => unknown) => read(session) }));
import { synchronizePanelAccount } from "./panel-sync.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const id = "11111111-1111-4111-8111-111111111111";
const context = { userId: "owner-a", supabase: { from: m.from } as unknown as SupabaseClient<Database> };
beforeEach(() => {
  vi.clearAllMocks(); m.allowed = true;
  const q = { select: vi.fn(), eq: vi.fn(), update: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: { id, engine: "progestor", panel_url: "https://progestor.net", session_ciphertext: "cipher", session_binding: `${id}:progestor:https://progestor.net` }, error: null }) };
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q); q.update.mockReturnValue(q); m.from.mockReturnValue(q);
});
it("a forced synchronization during cooldown returns cached health without provider calls", async () => {
  m.rpc.mockResolvedValue({ data: { allowed: false, nextSyncAt: "2026-11-18T20:30:00Z", health: { status: "active", total: 12, balance: "9.52" } }, error: null });
  expect(await synchronizePanelAccount(context, id)).toEqual({ status: "active", total: 12, balance: "9.52", nextSyncAt: "2026-11-18T20:30:00Z" });
  expect(m.open).not.toHaveBeenCalled(); expect(m.account).not.toHaveBeenCalled();
});
it("revoked permission denies synchronization before reservation and provider reads", async () => {
  m.allowed = false;
  await expect(synchronizePanelAccount(context, id)).rejects.toThrow("Forbidden");
  expect(m.from).not.toHaveBeenCalled(); expect(m.rpc).not.toHaveBeenCalled(); expect(m.account).not.toHaveBeenCalled();
});
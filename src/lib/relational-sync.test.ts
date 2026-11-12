import { beforeEach, expect, it, vi } from "vitest";
import { loadClientsRelational } from "./relational-sync";
const m = vi.hoisted(() => ({ profile: vi.fn(), rows: {} as Record<string, Record<string, unknown>[]>, fail: "" }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const q = { select: () => q, eq: (_key: string, uid: string) => { expect(uid).toBe("owner-a"); return q; }, order: () => q, maybeSingle: m.profile,
    range: async (from: number, to: number) => ({ data: m.rows[table]?.slice(from, to + 1) ?? [], error: m.fail === table ? { message: "read failed" } : null }) };
  return q;
} } }));
beforeEach(() => { m.fail = ""; m.rows = {}; m.profile.mockResolvedValue({ data: { migrated_to_relational: true }, error: null }); });
it("loads more than 1000 devices before whole-list mutations without losing child playlists", async () => {
  m.rows['customers'] = [{ id: "c", name: "Ana", whatsapp: "21999999999" }];
  m.rows['devices'] = Array.from({ length: 1001 }, (_, i) => ({ id: `d${i}`, legacy_id: `old${i}`, customer_id: "c", app_id: "ibo-player", mac: "AA", device_key: "", notes: null, last_access: null }));
  m.rows['playlists'] = Array.from({ length: 1001 }, (_, i) => ({ id: `p${i}`, legacy_id: `oldp${i}`, device_id: `d${i}`, name: "TV", url: "url", pin: null, locked: false, status: "active" }));
  const result = await loadClientsRelational("owner-a");
  expect(result).toHaveLength(1001);
  expect(result?.[1000]?.playlists[0]?.id).toBe("oldp1000");
});
it("throws on a failed authoritative read rather than authorizing an empty save", async () => {
  m.fail = "devices";
  await expect(loadClientsRelational("owner-a")).rejects.toThrow("read failed");
});
it("returns null only for an explicitly unmigrated account", async () => {
  m.profile.mockResolvedValue({ data: { migrated_to_relational: false }, error: null });
  expect(await loadClientsRelational("owner-a")).toBeNull();
});
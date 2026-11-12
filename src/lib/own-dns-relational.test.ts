import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadOwnDnsRelational, syncOwnDnsRelational } from "./own-dns-relational";

const state = vi.hoisted(() => ({
  migrated: true,
  rows: [] as { id: string; legacy_id: string; name: string; url: string; reseller_id: string }[],
  calls: [] as { table: string; operation: string; owner: string | undefined }[],
  failWrite: false,
  failRead: false,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    let owner: string | undefined;
    let operation = "select";
    let removed: string[] = [];
    const query = {
      select: () => query,
      eq: (_column: string, value: string) => { owner = value; return query; },
      order: () => query,
      maybeSingle: async () => ({ data: { migrated_to_relational: state.migrated }, error: null }),
      upsert: async (rows: typeof state.rows) => {
        state.calls.push({ table, operation: "upsert", owner: rows[0]?.reseller_id });
        if (state.failWrite) return { error: new Error("write failed") };
        for (const row of rows) {
          const existing = state.rows.find((r) => r.reseller_id === row.reseller_id && r.legacy_id === row.legacy_id);
          if (existing) Object.assign(existing, row);
          else state.rows.push({ ...row, id: `uuid-${row.legacy_id}` });
        }
        return { error: null };
      },
      delete: () => { operation = "delete"; return query; },
      in: (_column: string, ids: string[]) => { removed = ids; return query; },
      then: (resolve: (result: unknown) => unknown) => {
        state.calls.push({ table, operation, owner });
        if (state.failRead) return Promise.resolve(resolve({ data: null, error: new Error("read failed") }));
        if (operation === "delete") state.rows = state.rows.filter((r) => r.reseller_id !== owner || !removed.includes(r.id));
        return Promise.resolve(resolve({ data: state.rows.filter((r) => r.reseller_id === owner).map((r) => ({ ...r })), error: null }));
      },
    };
    return query;
  },
} }));

const saved = { id: "orion", name: "Orion", url: "http://recargasprooficial.sbs" };
beforeEach(() => {
  state.migrated = true; state.failWrite = false; state.failRead = false; state.calls = [];
  state.rows = [{ ...saved, id: "relational-uuid", legacy_id: saved.id, reseller_id: "account-a" }];
});

describe("DNS relational cutover", () => {
  it("preserves the original non-UUID identity, name and URL", async () => {
    expect(await loadOwnDnsRelational("account-a")).toEqual([saved]);
  });
  it("leaves unmigrated accounts using legacy reads", async () => {
    state.migrated = false;
    expect(await loadOwnDnsRelational("account-a")).toBeNull();
    expect(state.calls).toEqual([]);
  });
  it("does not turn a failed read into an empty authoritative list", async () => {
    state.failRead = true;
    await expect(loadOwnDnsRelational("account-a")).rejects.toThrow("read failed");
  });
  it("repeated saves do not duplicate the migrated DNS", async () => {
    await syncOwnDnsRelational("account-a", [saved]);
    await syncOwnDnsRelational("account-a", [saved]);
    expect(state.rows).toHaveLength(1);
    expect(state.rows[0]?.id).toBe("relational-uuid");
  });
  it("deletes stale DNS only in the selected account", async () => {
    state.rows.push({ ...saved, legacy_id: saved.id, id: "other-uuid", reseller_id: "account-b" });
    await syncOwnDnsRelational("account-a", []);
    expect(state.rows.map((r) => r.reseller_id)).toEqual(["account-b"]);
    expect(state.calls.every((call) => call.owner === "account-a")).toBe(true);
  });
  it("does not remove previous DNS when upserting fails", async () => {
    state.failWrite = true;
    await expect(syncOwnDnsRelational("account-a", [{ ...saved, id: "new" }])).rejects.toThrow("write failed");
    expect(state.rows[0]?.legacy_id).toBe("orion");
    expect(state.calls.some((call) => call.operation === "delete")).toBe(false);
  });
});
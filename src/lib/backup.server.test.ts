import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ from: vi.fn(), upsert: vi.fn(), maybeSingle: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: m.from },
}));

import { readCloudBackup, saveCloudBackup } from "./backup.server";

beforeEach(() => {
  vi.clearAllMocks();
  const q = {
    select: () => q,
    eq: () => q,
    upsert: m.upsert,
    maybeSingle: m.maybeSingle,
  };
  m.from.mockReturnValue(q);
});

describe("local Supabase cloud backups", () => {
  it("saves snapshot to app_cloud_backups", async () => {
    m.upsert.mockResolvedValueOnce({ error: null });
    const res = await saveCloudBackup("user-1", { store: {} });
    expect(res.updatedAt).toBeTruthy();
    expect(m.from).toHaveBeenCalledWith("app_cloud_backups");
  });

  it("falls back to user_store when app_cloud_backups table is not created yet", async () => {
    m.upsert
      .mockResolvedValueOnce({ error: { code: "42P01", message: "relation does not exist" } })
      .mockResolvedValueOnce({ error: null });
    await saveCloudBackup("user-1", { store: { a: 1 } });
    expect(m.from).toHaveBeenNthCalledWith(1, "app_cloud_backups");
    expect(m.from).toHaveBeenNthCalledWith(2, "user_store");
  });

  it("reads snapshot from app_cloud_backups", async () => {
    m.maybeSingle.mockResolvedValueOnce({ data: { data: { store: {} }, updated_at: "2026-12-01T00:00:00Z" }, error: null });
    expect(await readCloudBackup("user-1")).toEqual({ data: { store: {} }, updated_at: "2026-12-01T00:00:00Z" });
  });
});

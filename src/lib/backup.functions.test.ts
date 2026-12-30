import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  collect: vi.fn(),
  restore: vi.fn(),
  saveCloud: vi.fn(),
  readCloud: vi.fn(),
  access: vi.fn(),
  save: vi.fn(),
  client: { from: vi.fn() },
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (fn: (input: unknown) => unknown) => (args: { data?: unknown } = {}) =>
        fn({ data: args.data, context: { supabase: m.client, userId: "owner-a", claims: { email: "a@example.test" } } }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("./feature-access", () => ({ assertAnyFeature: m.access }));
vi.mock("./backup-data", () => ({
  collectAccountBackup: m.collect,
  restoreAccountBackup: m.restore,
  restoreBackupInput: { parse: (v: unknown) => v },
}));
vi.mock("./backup.server", () => ({ saveCloudBackup: m.saveCloud, readCloudBackup: m.readCloud }));

import { getAccountBackup, restoreBackup, syncBackupNow } from "./backup.functions";

beforeEach(() => {
  vi.resetAllMocks();
  m.collect.mockResolvedValue({ store: {}, clientes: [], dns: [] });
  m.saveCloud.mockResolvedValue({ updatedAt: "2026-12-01T00:00:00Z" });
  m.save.mockResolvedValue({ error: null });
  m.client.from.mockReturnValue({ upsert: m.save });
});

it("does not save cloud backup when authoritative collection fails and records failure", async () => {
  m.collect.mockRejectedValue(new Error("Read failed"));
  const result = await syncBackupNow();
  expect(result).toMatchObject({ ok: false, error: "Read failed" });
  expect(m.saveCloud).not.toHaveBeenCalled();
  expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ user_id: "owner-a", value: expect.objectContaining({ ok: false }) }));
});

it("reports status write failures instead of claiming success", async () => {
  m.save.mockResolvedValue({ error: { message: "denied" } });
  expect(await syncBackupNow()).toMatchObject({ ok: false, error: "Backup salvo, mas não foi possível registrar o status." });
});

it("exports and restores only the authenticated account through its RLS client", async () => {
  expect(JSON.parse(await getAccountBackup())).toEqual({ store: {}, clientes: [], dns: [] });
  expect(m.collect).toHaveBeenCalledWith(m.client, "owner-a");
  await restoreBackup({ data: { store: { other: [1] } } });
  expect(m.restore).toHaveBeenCalledWith(m.client, "owner-a", { store: { other: [1] } });
  expect(m.access).toHaveBeenCalledWith(m.client, ["backups"]);
});

it("feature denial prevents export, upload and restoration", async () => {
  m.access.mockRejectedValue(new Error("Forbidden"));
  await expect(getAccountBackup()).rejects.toThrow("Forbidden");
  await expect(syncBackupNow()).rejects.toThrow("Forbidden");
  await expect(restoreBackup({ data: { store: {} } })).rejects.toThrow("Forbidden");
  expect(m.collect).not.toHaveBeenCalled();
  expect(m.restore).not.toHaveBeenCalled();
  expect(m.saveCloud).not.toHaveBeenCalled();
});
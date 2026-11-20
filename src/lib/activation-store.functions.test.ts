import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ role: "owner" as string | null, rows: [] as unknown[], from: vi.fn(), writes: vi.fn(), filters: vi.fn(), readError: null as unknown }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (input: unknown) => input;
  const builder = { middleware: () => builder, inputValidator: (fn: typeof validate) => { validate = fn; return builder; }, handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown } = {}) => fn({ data: validate(args.data), context: { userId: "owner-a", supabase: { from: m.from } } }) };
  return builder;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import { readActivationCatalog, saveActivationPreference, selectAllActivationPreferences } from "./activation-store.functions";
beforeEach(() => {
  vi.clearAllMocks(); m.role = "owner"; m.rows = []; m.readError = null;
  m.from.mockImplementation((table: string) => {
    const q = { select: () => q, eq: (key: string, value: unknown) => { m.filters(table, key, value); return q; }, maybeSingle: async () => table === "user_roles" ? { data: m.role ? { role: m.role } : null, error: null } : { data: { value: m.rows }, error: m.readError }, upsert: async (value: unknown) => { m.writes(value); return { error: null }; } };
    return q;
  });
});
it.each([null, "master", "reseller"])("rejects catalog reads and writes for %s before accessing saved catalog", async (role) => {
  m.role = role;
  await expect(readActivationCatalog()).rejects.toThrow("Owner");
  await expect(saveActivationPreference({ data: { slug: "bob-player", salePrice: 30, enabled: true } })).rejects.toThrow("Owner");
  await expect(selectAllActivationPreferences()).rejects.toThrow("Owner");
  expect(m.from.mock.calls.some(([table]) => table === "user_store")).toBe(false);
  expect(m.writes).not.toHaveBeenCalled();
});
it("saves only the authenticated Owner's preparation and preserves other app settings", async () => {
  m.rows = [{ slug: "ibo-player", salePrice: 40, enabled: false }];
  const result = await saveActivationPreference({ data: { slug: "bob-player", salePrice: 30, enabled: true } });
  expect(result).toEqual([{ slug: "ibo-player", salePrice: 40, enabled: false }, { slug: "bob-player", salePrice: 30, enabled: true }]);
  expect(m.filters).toHaveBeenCalledWith("user_store", "user_id", "owner-a");
  expect(m.writes).toHaveBeenCalledWith(expect.objectContaining({ user_id: "owner-a", key: "activation-store-catalog-v1", value: result }));
});
it("does not overwrite preferences after a failed read", async () => {
  m.readError = new Error("offline");
  await expect(saveActivationPreference({ data: { slug: "bob-player", salePrice: 30, enabled: true } })).rejects.toThrow("ler");
  await expect(selectAllActivationPreferences()).rejects.toThrow("ler");
  expect(m.writes).not.toHaveBeenCalled();
});
it("selects all 200 apps with one Owner-scoped save and reads back retained prices", async () => {
  m.rows = [{ slug: "bob-player", salePrice: 27, costPrice: 8, enabled: false }, { slug: "clouddy", salePrice: 50, enabled: false }];
  const result = await selectAllActivationPreferences();
  m.rows = result;
  const read = await readActivationCatalog();
  expect(read.filter((app) => app.enabled)).toHaveLength(200);
  expect(read.find((app) => app.slug === "bob-player")).toEqual({ slug: "bob-player", salePrice: 27, costPrice: 8, enabled: true });
  expect(read.find((app) => app.slug === "clouddy")).toEqual({ slug: "clouddy", salePrice: 50, enabled: false });
  expect(m.writes).toHaveBeenCalledTimes(1);
  expect(m.writes).toHaveBeenCalledWith(expect.objectContaining({ user_id: "owner-a", key: "activation-store-catalog-v1", value: result }));
});
it("saves and reads back an app outside the former six-app selection", async () => {
  const result = await saveActivationPreference({ data: { slug: "assist-pro", salePrice: 30, costPrice: 11, enabled: true } });
  m.rows = result;
  expect(await readActivationCatalog()).toEqual([{ slug: "assist-pro", salePrice: 30, costPrice: 11, enabled: true }]);
  expect(m.writes).toHaveBeenCalledWith(expect.objectContaining({ user_id: "owner-a", value: result }));
});
it("saves a new supplier app with an editable sale price and retains other selections", async () => {
  m.rows = [{ slug: "bob-player", salePrice: 16.5, costPrice: 11.5, enabled: true }];
  const result = await saveActivationPreference({ data: { slug: "nuvtv", salePrice: 19, costPrice: 11, enabled: true } });
  m.rows = result;
  expect(await readActivationCatalog()).toEqual([
    { slug: "bob-player", salePrice: 16.5, costPrice: 11.5, enabled: true },
    { slug: "nuvtv", salePrice: 19, costPrice: 11, enabled: true },
  ]);
});
it("preserves saved settings for removed supplier apps when saving a new official app", async () => {
  m.rows = [{ slug: "clouddy", salePrice: 50, enabled: true }];
  expect(await readActivationCatalog()).toEqual(m.rows);
  const result = await saveActivationPreference({ data: { slug: "playsim", salePrice: 40, enabled: true } });
  expect(result).toEqual([{ slug: "clouddy", salePrice: 50, enabled: true }, { slug: "playsim", salePrice: 40, enabled: true }]);
});
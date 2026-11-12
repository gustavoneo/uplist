import { expect, it, vi } from "vitest";
import { assertAnyFeature } from "./feature-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
it("denies operations when no related feature is released", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
  await expect(assertAnyFeature({ rpc } as unknown as SupabaseClient<Database>, ["clientes", "playlists"])).rejects.toThrow("não está liberada");
});
it("permits shared portal operations when one related feature is released", async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ data: false, error: null }).mockResolvedValueOnce({ data: true, error: null });
  await expect(assertAnyFeature({ rpc } as unknown as SupabaseClient<Database>, ["clientes", "playlists"])).resolves.toBeUndefined();
  expect(rpc).toHaveBeenCalledWith("uplist_feature_enabled", { _area: "playlists" });
});
it("fails closed when permissions cannot be verified", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: true, error: new Error("offline") });
  await expect(assertAnyFeature({ rpc } as unknown as SupabaseClient<Database>, ["backups"])).rejects.toThrow("verificar as permissões");
});
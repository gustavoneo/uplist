import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), login: vi.fn(), open: vi.fn(), seal: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc } }));
vi.mock("./panel-session.server", () => ({ openSession: m.open, sealSession: m.seal }));
vi.mock("./progestor.server", async (original) => ({ ...await original<typeof import("./progestor.server")>(), loginProgestor: m.login }));
import { withProgestorRecovery } from "./progestor-recovery.server";
import { ProgestorSessionExpiredError } from "./progestor.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const id = "11111111-1111-4111-8111-111111111111";
function setup() {
  const q = { select: vi.fn(), eq: vi.fn(), update: vi.fn(), maybeSingle: vi.fn() };
  q.select.mockImplementation(() => q); q.eq.mockReturnValue(q); q.update.mockReturnValue(q);
  q.maybeSingle.mockResolvedValue({ data: { engine: "progestor", panel_url: "https://progestor.net", session_ciphertext: "cipher", session_binding: `${id}:progestor:https://progestor.net` }, error: null });
  const c = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: { username: "test", password_ciphertext: "encrypted-password" }, error: null }) };
  c.select.mockReturnValue(c); c.eq.mockReturnValue(c);
  const from = vi.fn((table) => table === "panel_credentials" ? c : q);
  const context = { userId: "owner-a", supabase: { from } as unknown as SupabaseClient<Database> };
  return { context, q, c, from };
}
beforeEach(() => { vi.clearAllMocks(); m.open.mockImplementation((cipher) => cipher === "encrypted-password" ? "synthetic-password" : "old-session"); m.login.mockResolvedValue("new-session"); m.seal.mockReturnValue("new-cipher"); m.rpc.mockResolvedValue({ data: { allowed: true }, error: null }); });
it("renews a rejected read once using only owner-bound encrypted credentials", async () => {
  const { context, q, c } = setup();
  q.select.mockImplementation(() => q.update.mock.calls.length ? Promise.resolve({ data: [{ id }], error: null }) : q);
  const read = vi.fn().mockRejectedValueOnce(new ProgestorSessionExpiredError("expired")).mockResolvedValueOnce({ total: 12 });
  expect(await withProgestorRecovery(context, id, "old-session", read)).toEqual({ total: 12 });
  expect(m.login).toHaveBeenCalledExactlyOnceWith("test", "synthetic-password", false);
  expect(m.open).toHaveBeenCalledWith("encrypted-password", "owner-a", `credentials:${id}:progestor:https://progestor.net`);
  expect(c.eq).toHaveBeenCalledWith("user_id", "owner-a");
  expect(q.update).toHaveBeenCalledWith({ session_ciphertext: "new-cipher", session_binding: `${id}:progestor:https://progestor.net` });
  expect(read.mock.calls).toEqual([["old-session"], ["new-session"]]);
});
it.each(["HTTP 403", "HTTP 429", "timeout", "network error"])("never reconnects on %s", async (message) => {
  const { context, from } = setup(); const read = vi.fn().mockRejectedValue(new Error(message));
  await expect(withProgestorRecovery(context, id, "old-session", read)).rejects.toThrow(message);
  expect(m.login).not.toHaveBeenCalled(); expect(from).not.toHaveBeenCalled(); expect(read).toHaveBeenCalledTimes(1);
});
it("blocked recovery never logs in or retries the rejected read", async () => {
  const { context } = setup(); m.rpc.mockResolvedValue({ data: { allowed: false }, error: null });
  const read = vi.fn().mockRejectedValue(new ProgestorSessionExpiredError("expired"));
  await expect(withProgestorRecovery(context, id, "old-session", read)).rejects.toThrow("expired");
  expect(m.login).not.toHaveBeenCalled(); expect(read).toHaveBeenCalledTimes(1);
});
it("a failed renewed read is not retried again", async () => {
  const { context, q } = setup(); q.select.mockImplementation(() => q.update.mock.calls.length ? Promise.resolve({ data: [{ id }], error: null }) : q);
  const read = vi.fn().mockRejectedValue(new ProgestorSessionExpiredError("expired"));
  await expect(withProgestorRecovery(context, id, "old-session", read)).rejects.toThrow("expired");
  expect(m.login).toHaveBeenCalledTimes(1); expect(read).toHaveBeenCalledTimes(2);
});
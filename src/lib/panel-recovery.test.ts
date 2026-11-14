import { describe, expect, it, vi } from "vitest";
import { recoverPanelConnection, type RecoveryReads } from "./panel-recovery";
import { SigmaSessionExpiredError } from "./sigma-browser";
import type { PanelServer } from "./panels";

const server: PanelServer = { id: "vellaris", name: "Vellaris", engine: "sigma", panel_url: "https://painelvellaris.top", connected_at: null };
const session = { token: "synthetic", balance: "5" };
function reads(): RecoveryReads {
  return { prepare: vi.fn().mockResolvedValue({ origin: server.panel_url }), account: vi.fn().mockResolvedValue({ username: "test-user", balance: "70.3" }), sigma: vi.fn().mockResolvedValue({ customers: [], total: 42, page: 1, pages: 2 }), progestor: vi.fn().mockResolvedValue({ total: 8 }) };
}
describe("automatic saved panel recovery", () => {
  it("reuses the saved Sigma token and reads real counts without login credentials", async () => {
    const api = reads();
    expect(await recoverPanelConnection(server, session, api)).toMatchObject({ status: "active", total: 42, balance: "70.3", username: "test-user" });
    expect(api.prepare).toHaveBeenCalledWith("vellaris");
    expect(api.account).toHaveBeenCalledWith(server.panel_url, "synthetic");
    expect(api.sigma).toHaveBeenCalledTimes(1);
    expect(api.progestor).not.toHaveBeenCalled();
  });
  it("restores ProGestor using the server-bound saved session through customer reads", async () => {
    const api = reads();
    expect(await recoverPanelConnection({ ...server, id: "pro", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13T17:00:00Z" }, undefined, api)).toMatchObject({ status: "active", total: 8 });
    expect(api.progestor).toHaveBeenCalledWith("pro");
    expect(api.account).not.toHaveBeenCalled();
  });
  it("keeps transient failures separate from provider rejection and never retries", async () => {
    const api = reads(); vi.mocked(api.sigma).mockRejectedValue(new Error("network unavailable"));
    expect(await recoverPanelConnection(server, session, api)).toMatchObject({ status: "unavailable" });
    expect(api.sigma).toHaveBeenCalledTimes(1);
  });
  it("publishes ProGestor credits and username during saved-session recovery", async () => {
    const api = reads();
    vi.mocked(api.progestor).mockResolvedValue({ total: 12, balance: "9.52", username: "test-user" });
    expect(await recoverPanelConnection({ ...server, id: "pro", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13T17:00:00Z" }, undefined, api))
      .toMatchObject({ status: "active", total: 12, balance: "9.52", username: "test-user" });
    expect(api.progestor).toHaveBeenCalledTimes(1);
  });
  it("marks rejected Sigma sessions expired rather than claiming reconnection", async () => {
    const api = reads(); vi.mocked(api.account).mockRejectedValue(new SigmaSessionExpiredError("Conecte novamente."));
    expect(await recoverPanelConnection(server, session, api)).toMatchObject({ status: "expired" });
    expect(api.sigma).not.toHaveBeenCalled();
  });
  it("does not contact unsupported panels or panels without saved sessions", async () => {
    const api = reads();
    await recoverPanelConnection(server, undefined, api);
    await recoverPanelConnection({ ...server, engine: "koffice", panel_url: "https://unverified.example" }, session, api);
    expect(api.prepare).not.toHaveBeenCalled(); expect(api.progestor).not.toHaveBeenCalled();
  });
  it("recognizes refused ProGestor sessions without treating transport failures as expiration", async () => {
    const pro: PanelServer = { ...server, engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13T17:00:00Z" };
    const api = reads(); vi.mocked(api.progestor).mockRejectedValue(new Error("Sessão não aceita ou expirada. Conecte sua conta novamente."));
    expect((await recoverPanelConnection(pro, undefined, api)).status).toBe("expired");
    vi.mocked(api.progestor).mockRejectedValue(new Error("Não foi possível estabelecer comunicação com o ProGestor. A conexão não foi confirmada."));
    expect((await recoverPanelConnection(pro, undefined, api)).status).toBe("unavailable");
  });
});
it("CineHUB restores the same Sigma session without credentials or new login", async () => {
  const api = reads();
  vi.mocked(api.prepare).mockResolvedValue({ origin: "https://painelcinehub.top" });
  expect(await recoverPanelConnection({ ...server, id: "cine", name: "CineHUB", panel_url: "https://painelcinehub.top" }, session, api)).toMatchObject({ status: "active", total: 42 });
  expect(api.account).toHaveBeenCalledWith("https://painelcinehub.top", "synthetic");
  expect(api.progestor).not.toHaveBeenCalled();
});

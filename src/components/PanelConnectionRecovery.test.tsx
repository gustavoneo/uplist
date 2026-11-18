import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { PanelConnectionRecovery, usePanelRecovery } from "./PanelConnectionRecovery";
import { beginPanelSync } from "@/lib/panel-sync.functions";
const m = vi.hoisted(() => ({ sessions: { vellaris: { token: "synthetic", balance: "5" } } as Record<string, { token: string; balance: string }>, setSessions: vi.fn(), recover: vi.fn(), servers: [{ id: "vellaris", name: "Vellaris", engine: "sigma", panel_url: "https://painelvellaris.top", connected_at: null }] }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: m.servers }) }));
vi.mock("@/lib/panels.functions", () => ({ getPanelConnection: vi.fn(), getPanelCustomers: vi.fn(), prepareSigmaConnection: vi.fn(), getPanelAccount: vi.fn(), prepareKofficeConnection: vi.fn() }));
vi.mock("@/lib/panel-sync.functions", () => ({
  beginPanelSync: vi.fn(async () => ({ allowed: true, claimId: "11111111-1111-4111-8111-111111111111", nextSyncAt: new Date(Date.now() + 1800000).toISOString() })),
  finishPanelSync: vi.fn(async () => ({ saved: true })), syncPanelAccount: vi.fn(),
}));
vi.mock("./PanelSessions", () => ({ usePanelSessions: () => ({ sessions: m.sessions, setSessions: m.setSessions }) }));
vi.mock("@/lib/panel-recovery", () => ({ recoverPanelConnection: m.recover, PANEL_SYNC_INTERVAL_MS: 30 * 60 * 1000 }));
function State() { const { health, togglePause, refresh } = usePanelRecovery(); return <><output>{health["vellaris"]?.status ?? "idle"}</output><button onClick={() => togglePause("vellaris")}>pause</button><button onClick={() => void refresh("vellaris")}>refresh</button></>; }
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });
it("checks a saved connection only once even when startup effects replay", async () => {
  m.recover.mockResolvedValue({ status: "active", total: 42 });
  const view = render(<StrictMode><PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery></StrictMode>);
  await screen.findByText("active");
  view.rerender(<StrictMode><PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery></StrictMode>);
  expect(m.recover).toHaveBeenCalledTimes(1);
});
it("does not check panel sessions when panel permission is unavailable", async () => {
  render(<PanelConnectionRecovery userId="a" allowed={false}><State /></PanelConnectionRecovery>);
  await waitFor(() => expect(screen.getByText("idle")).toBeInTheDocument());
  expect(m.recover).not.toHaveBeenCalled();
});
it("retains saved sessions after a transient failure", async () => {
  m.recover.mockResolvedValue({ status: "unavailable", message: "network" });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await screen.findByText("unavailable");
  expect(m.setSessions).not.toHaveBeenCalled();
});
it("removes only the rejected token while retaining other connections", async () => {
  m.recover.mockResolvedValue({ status: "expired" });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await screen.findByText("expired");
  const action = m.setSessions.mock.calls[0]?.[0];
  expect(action({ vellaris: { token: "synthetic" }, x3: { token: "other" } })).toEqual({ x3: { token: "other" } });
  expect(action({ vellaris: { token: "new-login" } })).toEqual({ vellaris: { token: "new-login" } });
});
it("refreshes saved panel reads at 30 minutes, never earlier", async () => {
  vi.useFakeTimers();
  m.recover.mockResolvedValue({ status: "active" });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(m.recover).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(30 * 60 * 1000 - 1); });
  expect(m.recover).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(m.recover).toHaveBeenCalledTimes(2);
});
it("does not perform scheduled reads while panel synchronization is paused", async () => {
  vi.useFakeTimers();
  m.recover.mockResolvedValue({ status: "active" });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { screen.getByText("pause").click(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(30 * 60 * 1000); });
  expect(m.recover).toHaveBeenCalledTimes(1);
});
it("manual refresh cannot bypass the 30-minute lock", async () => {
  m.recover.mockResolvedValue({ status: "active" });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await screen.findByText("active");
  await act(async () => { screen.getByText("refresh").click(); screen.getByText("refresh").click(); });
  expect(m.recover).toHaveBeenCalledTimes(1);
});
it("reload restores cached health without repeating provider reads", async () => {
  vi.mocked(beginPanelSync).mockResolvedValueOnce({ allowed: false, nextSyncAt: new Date(Date.now() + 1800000).toISOString(), health: { status: "active", total: 42 } });
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await screen.findByText("active");
  expect(m.recover).not.toHaveBeenCalled();
});
it("reservation failures never become an automatic request every second", async () => {
  vi.useFakeTimers();
  vi.mocked(beginPanelSync).mockRejectedValueOnce(new Error("offline"));
  render(<PanelConnectionRecovery userId="a" allowed><State /></PanelConnectionRecovery>);
  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(beginPanelSync).toHaveBeenCalledTimes(1);
  expect(m.recover).not.toHaveBeenCalled();
});
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ data: [] as { id: string; name: string; engine: string; panel_url: string; connected_at: string | null }[], sessions: {} as Record<string, { token: string; balance: string }> }));
vi.mock("@tanstack/react-query", () => ({ queryOptions: (options: unknown) => options, useSuspenseQuery: () => ({ data: m.data }) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/panels.functions", () => ({ getPanelConnection: vi.fn() }));
vi.mock("@/components/PanelSessions", () => ({ usePanelSessions: () => ({ sessions: m.sessions }) }));
vi.mock("@/components/PanelServerChange", () => ({ PanelServerChange: ({ connectionId }: { connectionId: string }) => <output data-testid="change">{connectionId}</output> }));
vi.mock("@/components/SigmaMigration", () => ({ SigmaMigration: ({ connectionId }: { connectionId: string }) => <output data-testid="migration">{connectionId}</output> }));
vi.mock("@/components/ProgestorMigration", () => ({ ProgestorMigration: () => null }));
import { PanelWorkspace } from "./PanelWorkspace";
afterEach(() => { cleanup(); m.data = []; m.sessions = {}; });
it("defaults to a connected panel and switches each client's workspace by connection ID", () => {
  m.data = [
    { id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null },
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
  ];
  m.sessions = { slim: { token: "synthetic-a", balance: "1" }, x3: { token: "synthetic-b", balance: "2" } };
  render(<PanelWorkspace userId="owner" mode="change" />);
  expect(screen.getByTestId("change")).toHaveTextContent("slim");
  fireEvent.click(screen.getByRole("button", { name: /X3/ }));
  expect(screen.getByTestId("change")).toHaveTextContent("x3");
});
it("uses migration instead of internal changes in import mode", () => {
  m.data = [{ id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null }];
  m.sessions = { slim: { token: "synthetic", balance: "1" } };
  render(<PanelWorkspace userId="owner" mode="import" />);
  expect(screen.getByTestId("migration")).toHaveTextContent("slim");
  expect(screen.queryByTestId("change")).not.toBeInTheDocument();
});
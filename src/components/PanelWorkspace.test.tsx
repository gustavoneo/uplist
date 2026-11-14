import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ authorize: vi.fn(), customers: vi.fn(), playlist: vi.fn(), migration: vi.fn(), source: vi.fn(), data: [] as { id: string; name: string; engine: string; panel_url: string; connected_at: string | null }[], sessions: {} as Record<string, { token: string; balance: string }> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/sigma-browser", () => ({ sigmaServerChange: { customers: m.customers, playlist: m.playlist } }));
vi.mock("@tanstack/react-query", () => ({ queryOptions: (options: unknown) => options, useSuspenseQuery: () => ({ data: m.data }) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/lib/panels.functions", () => ({ getPanelConnection: vi.fn(), prepareSigmaServerChange: m.authorize }));
vi.mock("@/components/PanelSessions", () => ({ usePanelSessions: () => ({ sessions: m.sessions }) }));
vi.mock("@/components/PanelServerChange", () => ({ PanelServerChange: ({ connectionId }: { connectionId: string }) => <output data-testid="change">{connectionId}</output> }));
vi.mock("@/components/SigmaMigration", () => ({ SigmaMigration: (props: { connectionId: string }) => { m.migration(props); return <output data-testid="migration">{props.connectionId}</output>; } }));
vi.mock("@/components/ProgestorMigration", () => ({ ProgestorMigration: () => null }));
vi.mock("@/components/PanelMigrationSource", () => ({ PanelMigrationSource: ({ server, onSelected }: { server: { id: string }; onSelected: (urls: string) => void }) => { m.source(server.id); return <button onClick={() => onSelected("https://old.example/get.php?username=one&password=test")}>{server.id} preparar</button>; } }));
import { PanelWorkspace } from "./PanelWorkspace";
afterEach(() => { cleanup(); m.data = []; m.sessions = {}; vi.clearAllMocks(); });
it("never mounts a customer source directory in playlist-only import, including after switching destination", () => {
  m.data = [
    { id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null },
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
  ];
  m.sessions = { slim: { token: "synthetic-a", balance: "1" }, x3: { token: "synthetic-b", balance: "2" } };
  const initialUrl = "https://old.example/get.php?username=one&password=test";
  render(<PanelWorkspace userId="owner" mode="import" initialUrl={initialUrl} playlistOnly />);
  expect(m.source).not.toHaveBeenCalled();
  expect(m.migration).toHaveBeenLastCalledWith(expect.objectContaining({ connectionId: "slim", connectionName: "SlimPlus", initialUrls: initialUrl, playlistOnly: true }));
  fireEvent.click(screen.getByRole("button", { name: /X3/ }));
  expect(m.source).not.toHaveBeenCalled();
  expect(m.migration).toHaveBeenLastCalledWith(expect.objectContaining({ connectionId: "x3", connectionName: "X3", initialUrls: initialUrl, playlistOnly: true }));
});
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
it("selects ProGestor as source and X3 as destination without sharing their connection IDs", () => {
  m.data = [
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
    { id: "pro", name: "ProGestor", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13" },
  ];
  m.sessions = { x3: { token: "synthetic", balance: "1" } };
  render(<PanelWorkspace userId="owner" mode="import" />);
  fireEvent.click(screen.getByRole("group", { name: "Servidores de origem" }).querySelectorAll("button")[2] as HTMLElement);
  expect(screen.queryByTestId("migration")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "pro preparar" }));
  expect(screen.getByTestId("migration")).toHaveTextContent("x3");
});
it("uses migration instead of internal changes in import mode", () => {
  m.data = [{ id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null }];
  m.sessions = { slim: { token: "synthetic", balance: "1" } };
  render(<PanelWorkspace userId="owner" mode="import" />);
  expect(screen.getByTestId("migration")).toHaveTextContent("slim");
  expect(screen.queryByTestId("change")).not.toBeInTheDocument();
});
it("locks the editor to SlimPlus and never offers X3 for internal changes", async () => {
  m.data = [
    { id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null },
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
  ];
  m.sessions = { slim: { token: "synthetic-a", balance: "1" }, x3: { token: "synthetic-b", balance: "2" } };
  const initialUrl = "https://slim.example/get.php?username=one&password=test";
  m.authorize.mockImplementation(async ({ data }: { data: { connectionId: string } }) => ({ origin: data.connectionId }));
  m.customers.mockImplementation(async (origin: string) => ({ customers: [{ id: "c", username: "one", url: origin === "slim" ? initialUrl : initialUrl.replace("slim.example", "x3.example") }], lastPage: 1 }));
  render(<PanelWorkspace userId="owner" mode="change" initialUrl={initialUrl} />);
  expect(screen.queryByTestId("change")).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByTestId("change")).toHaveTextContent("slim"));
  expect(screen.getByRole("button", { name: /SlimPlus/ })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /X3/ })).not.toBeInTheDocument();
});
it("does not mount any change workspace when the playlist origin is unknown", async () => {
  m.data = [{ id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null }];
  m.sessions = { slim: { token: "synthetic", balance: "1" } };
  m.authorize.mockResolvedValue({ origin: "slim" });
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  render(<PanelWorkspace userId="owner" mode="change" initialUrl="https://unknown.example/get.php?username=one" />);
  await screen.findByRole("alert");
  expect(screen.queryByTestId("change")).not.toBeInTheDocument();
});
it("binds the editor by exact username when its DNS differs from the panel playlist", async () => {
  m.data = [{ id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null }];
  m.sessions = { slim: { token: "synthetic", balance: "1" } };
  m.authorize.mockResolvedValue({ origin: "slim" });
  m.customers.mockResolvedValue({ customers: [{ id: "c", username: "153828", url: "https://alternate.example/get.php?username=153828" }], lastPage: 1 });
  render(<PanelWorkspace userId="owner" mode="change" initialUrl="http://cinemaxhub.xyz/get.php?username=153828" />);
  await waitFor(() => expect(screen.getByTestId("change")).toHaveTextContent("slim"));
  expect(m.customers).toHaveBeenCalledWith("slim", "synthetic", 1, "153828", "");
});
it("opens Vellaris for 153828 even when an earlier panel refuses its saved session", async () => {
  m.data = [
    { id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null },
    { id: "vellaris", name: "Vellaris", engine: "sigma", panel_url: "https://painelvellaris.top", connected_at: null },
  ];
  m.sessions = { slim: { token: "synthetic-a", balance: "1" }, vellaris: { token: "synthetic-b", balance: "1" } };
  m.authorize.mockImplementation(async ({ data }: { data: { connectionId: string } }) => ({ origin: data.connectionId }));
  m.customers.mockImplementation(async (origin: string) => {
    if (origin === "slim") throw new Error("Usuário, senha ou sessão não aceitos pelo painel. Conecte novamente.");
    return { customers: [{ id: "v", username: "153828" }], lastPage: 1 };
  });
  render(<PanelWorkspace userId="owner" mode="change" initialUrl="http://cinemaxhub.xyz/get.php?username=153828" />);
  await waitFor(() => expect(screen.getByTestId("change")).toHaveTextContent("vellaris"));
  expect(m.customers).toHaveBeenCalledWith("vellaris", "synthetic-b", 1, "153828", "");
});
it("does not select or mount unverified panel operations even with a stored token", () => {
  m.data = [
    { id: "cine", name: "Não integrado", engine: "koffice", panel_url: "https://unverified.example.com", connected_at: null },
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
  ];
  m.sessions = { cine: { token: "synthetic", balance: "1" } };
  render(<PanelWorkspace userId="owner" mode="import" />);
  for (const choice of screen.getAllByRole("button", { name: /Não integrado/ })) {
    expect(choice).toBeDisabled();
    fireEvent.click(choice);
  }
  expect(m.source).not.toHaveBeenCalled();
  expect(m.migration).not.toHaveBeenCalled();
  expect(m.authorize).not.toHaveBeenCalled();
});
it("CineHUB participates in the same Sigma migration and internal change flows", () => {
  m.data = [{ id: "cine", name: "CineHUB", engine: "sigma", panel_url: "https://painelcinehub.top", connected_at: null }];
  m.sessions = { cine: { token: "synthetic", balance: "1" } };
  const view = render(<PanelWorkspace userId="owner" mode="import" />);
  expect(m.migration).toHaveBeenLastCalledWith(expect.objectContaining({ connectionId: "cine" }));
  view.rerender(<PanelWorkspace userId="owner" mode="change" />);
  expect(screen.getByTestId("change")).toHaveTextContent("cine");
});
it("lets the customer choose between verified matching panels before opening internal destinations", async () => {
  m.data = [
    { id: "slim", name: "SlimPlus", engine: "sigma", panel_url: "https://painelplus.site", connected_at: null },
    { id: "x3", name: "X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null },
    { id: "other", name: "Outro painel", engine: "sigma", panel_url: "https://other.example", connected_at: null },
  ];
  m.sessions = { slim: { token: "a", balance: "1" }, x3: { token: "b", balance: "1" }, other: { token: "c", balance: "1" } };
  m.authorize.mockImplementation(async ({ data }: { data: { connectionId: string } }) => ({ origin: data.connectionId }));
  const initialUrl = "https://shared.example/get.php?username=one";
  m.customers.mockImplementation(async (origin: string) => ({ customers: [{ id: origin, username: origin === "other" ? "different" : "one", url: initialUrl }], lastPage: 1 }));
  render(<PanelWorkspace userId="owner" mode="change" initialUrl={initialUrl} />);
  await screen.findByRole("group", { name: "Painéis encontrados para este cliente" });
  expect(screen.queryByTestId("change")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Outro painel/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /X3/ }));
  expect(screen.getByTestId("change")).toHaveTextContent("x3");
  expect(screen.getByRole("button", { name: /X3/ })).toBeDisabled();
  expect(screen.queryByRole("button", { name: /SlimPlus/ })).not.toBeInTheDocument();
  expect(screen.queryByTestId("migration")).not.toBeInTheDocument();
});

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StrictMode } from "react";
const m = vi.hoisted(() => ({ authorize: vi.fn(), servers: vi.fn(), packages: vi.fn(), customers: vi.fn(), move: vi.fn(), playlist: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/panels.functions", () => ({ prepareSigmaServerChange: m.authorize }));
vi.mock("@/lib/sigma-browser", () => ({ sigmaMigration: { servers: m.servers, packages: m.packages }, sigmaServerChange: { customers: m.customers, move: m.move, playlist: m.playlist } }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[], vi.fn(), true] }));
vi.mock("@/lib/device-session", () => ({ sendPlaylistTo: vi.fn() }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange, disabled }: { children: React.ReactNode; value: string; onValueChange: (value: string) => void; disabled: boolean }) => <select value={value} disabled={disabled} onChange={(e) => onValueChange(e.target.value)}>{children}</select>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>, SelectTrigger: () => <option value="">Choose</option>, SelectValue: () => null,
  SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) => <option value={value}>{children}</option>,
}));
import { PanelServerChange } from "./PanelServerChange";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it("does not change a server before review and explicit confirmation and locks an uncertain result", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelvellaris.top" });
  m.servers.mockResolvedValue([{ id: "s1", name: "A", packages: [{ id: "p1", name: "IPTV" }] }, { id: "s2", name: "B", packages: [{ id: "p2", name: "IPTV" }] }]);
  m.customers.mockResolvedValue({ customers: [{ id: "c1", username: "test", serverId: "s1", server: "A", name: "", notes: "", expiry: "", status: "", owner: "" }], lastPage: 1 });
  m.playlist.mockResolvedValue(null);
  m.move.mockRejectedValue(new Error("uncertain"));
  render(<PanelServerChange connectionId="connection" session={{ token: "synthetic", balance: "5" }} />);
  await screen.findByText("test");
  const selects = screen.getAllByRole("combobox");
  fireEvent.change(selects[1] as HTMLElement, { target: { value: "s2" } });
  fireEvent.change(selects[2] as HTMLElement, { target: { value: "p2" } });
  fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
  fireEvent.click(screen.getByRole("button", { name: /Revisar troca/ }));
  expect(m.move).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar troca" }));
  await waitFor(() => expect(m.move).toHaveBeenCalledTimes(1));
  await screen.findByText(/Resultado não confirmado/);
  expect(screen.getByRole("button", { name: /Revisar troca/ })).toBeDisabled();
});
it("loads clients immediately with one server and commercial plan names", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelvellaris.top" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [{ id: "premium", name: "Premium" }] }]);
  m.customers.mockResolvedValue({ customers: [{ id: "c1", username: "single-client", serverId: "s1", server: "Principal", name: "", notes: "", expiry: "", status: "", owner: "" }], lastPage: 1 });
  render(<PanelServerChange connectionId="connection" session={{ token: "synthetic", balance: "5" }} />);
  await screen.findByText("single-client");
  expect(m.customers).toHaveBeenCalledWith("https://painelvellaris.top", "synthetic", 1, "", "");
  const selects = screen.getAllByRole("combobox");
  fireEvent.change(selects[2] as HTMLElement, { target: { value: "premium" } });
  fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
  expect(screen.getByRole("button", { name: /Revisar troca/ })).toBeEnabled();
  expect(m.move).not.toHaveBeenCalled();
});
it("keeps a returned server when plans fail and recovers on explicit refresh", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [] }]);
  m.packages.mockRejectedValueOnce(new Error("Planos indisponíveis")).mockResolvedValueOnce([{ id: "p1", name: "Premium" }]);
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  render(<PanelServerChange connectionId="connection" session={{ token: "synthetic", balance: "5" }} />);
  await screen.findByRole("alert");
  expect(screen.getAllByRole("combobox")[1]).toHaveValue("s1");
  fireEvent.click(screen.getByRole("button", { name: "Atualizar destinos" }));
  await waitFor(() => expect(screen.getAllByRole("combobox")[2]).toBeEnabled());
  expect(m.servers).toHaveBeenCalledTimes(2);
  expect(m.packages).toHaveBeenCalledTimes(2);
  expect(m.move).not.toHaveBeenCalled();
});
it("still reads clients if destination metadata fails", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelvellaris.top" });
  m.servers.mockRejectedValue(new Error("Destinos indisponíveis"));
  m.customers.mockResolvedValue({ customers: [{ id: "c2", username: "visible-client", serverId: "s1", server: "", name: "", notes: "", expiry: "", status: "", owner: "" }], lastPage: 1 });
  render(<PanelServerChange connectionId="connection" session={{ token: "synthetic", balance: "5" }} />);
  await screen.findByText("visible-client");
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: /Revisar troca/ })).toBeDisabled();
  expect(m.move).not.toHaveBeenCalled();
});
it("automatically loads destinations and plans when mount effects replay", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [] }]);
  m.packages.mockResolvedValue([{ id: "p1", name: "Premium" }]);
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  render(<StrictMode><PanelServerChange connectionId="connection" session={{ token: "synthetic", balance: "5" }} /></StrictMode>);
  await waitFor(() => expect(screen.getAllByRole("combobox")[1]).toHaveValue("s1"));
  await waitFor(() => expect(screen.getAllByRole("combobox")[2]).toBeEnabled());
  expect(m.packages).toHaveBeenCalledWith("https://painelx3.digital", "synthetic", "s1");
  expect(m.move).not.toHaveBeenCalled();
});
it("finds and changes the exact username within the bound panel despite a different DNS", async () => {
  const initialUrl = "https://slim.example/get.php?username=one&password=test";
  m.authorize.mockResolvedValue({ origin: "https://painelplus.site" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [{ id: "p1", name: "Premium" }] }]);
  m.customers.mockResolvedValue({ customers: [
    { id: "c1", username: "one", name: "Slim client", url: initialUrl.replace("slim.example", "alternate.example"), serverId: "s1" },
    { id: "c2", username: "one-other", name: "Other panel", url: initialUrl.replace("one", "one-other"), serverId: "s1" },
    { id: "c3", username: "other", name: "Unrelated client", url: initialUrl.replace("one", "other"), serverId: "s1" },
  ], lastPage: 1 });
  render(<PanelServerChange connectionId="slim" session={{ token: "synthetic", balance: "5" }} initialUrl={initialUrl} />);
  await screen.findByText("Slim client");
  expect(screen.queryByText("Other panel")).not.toBeInTheDocument();
  expect(screen.queryByText("Unrelated client")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Usuário no painel" })).toBeDisabled();
  expect(m.customers).toHaveBeenCalledWith("https://painelplus.site", "synthetic", 1, "one", "");
  fireEvent.change(screen.getAllByRole("combobox")[1] as HTMLElement, { target: { value: "s1" } });
  fireEvent.change(screen.getAllByRole("combobox")[2] as HTMLElement, { target: { value: "p1" } });
  fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
  fireEvent.click(screen.getByRole("button", { name: /Revisar troca/ }));
  m.move.mockResolvedValue({ url: initialUrl });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar troca" }));
  await waitFor(() => expect(m.move).toHaveBeenCalledTimes(1));
  expect(m.move).toHaveBeenCalledWith("https://painelplus.site", "synthetic", expect.objectContaining({ id: "c1" }), "s1", "p1", expect.any(Array));
});
it("marks Best Play as current without choosing a destination or moving the customer", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.servers.mockResolvedValue([
    { id: "best", name: "🟣 Best Play 🟣 (agora com 2 telas)", packages: [{ id: "p1", name: "Premium" }] },
    { id: "orion", name: "Orion", packages: [{ id: "p2", name: "Premium" }] },
  ]);
  m.customers.mockResolvedValue({ customers: [{ id: "customer", username: "952323004", name: "Cliente", serverId: "best", server: "Best Play" }], lastPage: 1 });
  render(<PanelServerChange connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrl="https://example.test/get.php?username=952323004" />);
  await waitFor(() => expect(screen.getAllByRole("combobox")[0]).toHaveValue("best"));
  expect(screen.getAllByRole("combobox")[0]).toBeDisabled();
  expect(screen.getAllByRole("combobox")[1]).toHaveValue("");
  fireEvent.change(screen.getAllByRole("combobox")[1] as HTMLElement, { target: { value: "orion" } });
  expect(screen.getAllByRole("combobox")[0]).toHaveValue("best");
  expect(screen.getAllByRole("combobox")[1]).toHaveValue("orion");
  expect(m.move).not.toHaveBeenCalled();
});
it("keeps the selected panel customer unique across all pages before allowing internal changes", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [{ id: "p1", name: "Premium" }] }]);
  m.customers.mockImplementation(async (_origin: string, _token: string, page: number) => ({ customers: [{ id: `c${page}`, username: "one", name: `Client ${page}` }], lastPage: 2 }));
  render(<PanelServerChange connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrl="https://example.test/get.php?username=one" />);
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledWith("https://painelx3.digital", "synthetic", 2, "one", "");
  expect(screen.getByRole("button", { name: /Revisar troca/ })).toBeDisabled();
  expect(m.move).not.toHaveBeenCalled();
});
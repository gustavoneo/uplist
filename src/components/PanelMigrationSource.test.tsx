import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ read: vi.fn(), prepare: vi.fn(), readSigma: vi.fn(), playlist: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/panels.functions", () => ({ getPanelCustomers: m.read, prepareSigmaMigration: m.prepare }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[], vi.fn(), true] }));
vi.mock("@/lib/sigma-browser", () => ({ readSigma: m.readSigma, sigmaServerChange: { playlist: m.playlist } }));
import { PanelMigrationSource } from "./PanelMigrationSource";
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });
it("selects and prepares the generated ProStreaming M3U without a Sigma lookup", async () => {
  const url = "http://hprodns.top:80/get.php?username=test-user&password=test-password&type=m3u_plus&output=ts";
  const selected = vi.fn();
  m.read.mockResolvedValue({ customers: [{ id: "pro-one", username: "test-user", screens: "1", url }], pages: 1 });
  render(<PanelMigrationSource server={{ id: "pro", name: "ProStreaming", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-14" }} onSelected={selected} />);
  await screen.findByText(/test-user ·/);
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("textbox", { name: "Lista de origem de test-user" })).toHaveValue(url);
  fireEvent.click(screen.getByRole("button", { name: /Preparar clientes/ }));
  await waitFor(() => expect(selected).toHaveBeenLastCalledWith(url));
  expect(m.playlist).not.toHaveBeenCalled();
  expect(m.prepare).not.toHaveBeenCalled();
});
it("loads ProGestor customers automatically and prepares only selected returned M3U URLs", async () => {
  const selected = vi.fn();
  m.read.mockResolvedValue({ customers: [{ id: "one", username: "one", name: "José Silva", screens: "2", expires: "", status: "active", url: "https://old.example/get.php?username=one&password=test" }], pages: 1 });
  render(<PanelMigrationSource server={{ id: "11111111-1111-4111-8111-111111111111", name: "ProGestor", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13" }} onSelected={selected} />);
  await screen.findByText(/one ·/);
  expect(screen.getByText("José Silva")).toBeInTheDocument();
  expect(m.read).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("checkbox"));
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  fireEvent.click(screen.getByRole("button", { name: "Copiar lista M3U de one" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://old.example/get.php?username=one&password=test"));
  fireEvent.click(screen.getByRole("button", { name: /Preparar clientes/ }));
  await waitFor(() => expect(selected).toHaveBeenLastCalledWith("https://old.example/get.php?username=one&password=test"));
});
it("preloads every source page and searches names or usernames without more requests", async () => {
  m.read.mockImplementation(({ data }: { data: { page: number } }) => Promise.resolve({
    customers: data.page === 1
      ? [{ id: "one", username: "12345", name: "José Silva", screens: "2" }]
      : [{ id: "two", username: "98765", name: "Maria Souza", screens: "1" }], pages: 2,
  }));
  render(<PanelMigrationSource server={{ id: "11111111-1111-4111-8111-111111111111", name: "ProGestor", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13" }} onSelected={vi.fn()} />);
  await screen.findByText("Maria Souza");
  await waitFor(() => expect(screen.queryByText("Carregando…")).not.toBeInTheDocument());
  expect(m.read).toHaveBeenCalledTimes(2);
  expect(m.read).toHaveBeenNthCalledWith(2, { data: { connectionId: "11111111-1111-4111-8111-111111111111", page: 2, search: "" } });
  const input = screen.getByRole("textbox", { name: "Buscar cliente de origem" });
  fireEvent.change(input, { target: { value: "jose" } });
  expect(screen.getByText("José Silva")).toBeInTheDocument();
  expect(screen.queryByText("Maria Souza")).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: "987" } });
  expect(screen.getByText("Maria Souza")).toBeInTheDocument();
  expect(screen.queryByText("José Silva")).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: "" } });
  expect(screen.getByText("José Silva")).toBeInTheDocument();
  expect(screen.getByText("Maria Souza")).toBeInTheDocument();
  expect(m.read).toHaveBeenCalledTimes(2);
});
const sigmaServer = { id: "sigma-one", name: "X3", engine: "sigma" as const, panel_url: "https://painelx3.digital", connected_at: "2026-11-13" };
it("reads a missing Sigma M3U on selection and copies it before preparing clients", async () => {
  m.prepare.mockResolvedValue({ origin: sigmaServer.panel_url });
  m.readSigma.mockResolvedValue({ customers: [{ id: "952745", username: "952745", name: "Catarina Baraúna", screens: "1" }], pages: 1 });
  m.playlist.mockResolvedValue("https://old.example/get.php?username=952745&password=test");
  const writeText = vi.fn().mockResolvedValue(undefined), selected = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<PanelMigrationSource server={sigmaServer} session={{ token: "test-token", balance: "1" }} onSelected={selected} />);
  await screen.findByText("Catarina Baraúna");
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => expect(screen.getByRole("textbox", { name: "Lista de origem de 952745" })).toHaveValue("https://old.example/get.php?username=952745&password=test"));
  expect(m.playlist).toHaveBeenCalledWith(sigmaServer.panel_url, "test-token", "952745");
  expect(m.prepare).toHaveBeenLastCalledWith({ data: { connectionId: "sigma-one" } });
  fireEvent.click(screen.getByRole("button", { name: "Copiar lista M3U de 952745" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://old.example/get.php?username=952745&password=test"));
  expect(selected).not.toHaveBeenCalledWith("https://old.example/get.php?username=952745&password=test");
  fireEvent.click(screen.getByRole("button", { name: /Preparar clientes/ }));
  await waitFor(() => expect(selected).toHaveBeenLastCalledWith("https://old.example/get.php?username=952745&password=test"));
  expect(m.playlist).toHaveBeenCalledTimes(1);
});
it("keeps manual M3U input available after a failed selection read", async () => {
  m.prepare.mockResolvedValue({ origin: sigmaServer.panel_url });
  m.readSigma.mockResolvedValue({ customers: [{ id: "one", username: "one", screens: "1" }], pages: 1 });
  m.playlist.mockRejectedValue(new Error("Painel indisponível"));
  const selected = vi.fn();
  render(<PanelMigrationSource server={sigmaServer} session={{ token: "test-token", balance: "1" }} onSelected={selected} />);
  await screen.findByText(/one ·/);
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  fireEvent.click(screen.getByRole("checkbox"));
  await screen.findByRole("alert");
  fireEvent.change(screen.getByRole("textbox", { name: "Lista de origem de one" }), { target: { value: "https://old.example/get.php?username=one&password=manual" } });
  fireEvent.click(screen.getByRole("button", { name: /Preparar clientes/ }));
  await waitFor(() => expect(selected).toHaveBeenLastCalledWith("https://old.example/get.php?username=one&password=manual"));
  expect(m.playlist).toHaveBeenCalledTimes(1);
});
it("discards a pending M3U when the named source connection changes", async () => {
  let resolvePlaylist: ((url: string) => void) | undefined;
  m.prepare.mockResolvedValue({ origin: sigmaServer.panel_url });
  m.readSigma.mockResolvedValue({ customers: [{ id: "one", username: "one", screens: "1" }], pages: 1 });
  m.playlist.mockImplementation(() => new Promise((resolve) => { resolvePlaylist = resolve; }));
  const view = render(<PanelMigrationSource server={sigmaServer} session={{ token: "test-token", balance: "1" }} onSelected={vi.fn()} />);
  await screen.findByText(/one ·/);
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => expect(m.playlist).toHaveBeenCalledTimes(1));
  view.rerender(<PanelMigrationSource server={{ ...sigmaServer, id: "sigma-two" }} session={{ token: "test-token", balance: "1" }} onSelected={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  resolvePlaylist?.("https://old.example/get.php?username=one&password=old");
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("textbox", { name: "Lista de origem de one" })).toHaveValue("");
});
it("does not overwrite a manually edited M3U with a late panel response", async () => {
  let resolvePlaylist: ((url: string) => void) | undefined;
  m.prepare.mockResolvedValue({ origin: sigmaServer.panel_url });
  m.readSigma.mockResolvedValue({ customers: [{ id: "one", username: "one", screens: "1" }], pages: 1 });
  m.playlist.mockImplementation(() => new Promise((resolve) => { resolvePlaylist = resolve; }));
  render(<PanelMigrationSource server={sigmaServer} session={{ token: "test-token", balance: "1" }} onSelected={vi.fn()} />);
  await screen.findByText(/one ·/);
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => expect(m.playlist).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByRole("textbox", { name: "Lista de origem de one" }), { target: { value: "https://manual.example/list.m3u" } });
  resolvePlaylist?.("https://old.example/list.m3u");
  await waitFor(() => expect(screen.getByRole("button", { name: /Preparar clientes/ })).toBeEnabled());
  expect(screen.getByRole("textbox", { name: "Lista de origem de one" })).toHaveValue("https://manual.example/list.m3u");
});
it("ignores a pending directory read after switching source connections", async () => {
  let resolveOld: ((value: unknown) => void) | undefined;
  m.read.mockImplementation(({ data }: { data: { connectionId: string } }) => data.connectionId === "old"
    ? new Promise((resolve) => { resolveOld = resolve; })
    : Promise.resolve({ customers: [{ id: "new", username: "new-user", name: "Novo cliente", screens: "1" }], pages: 1 }));
  const server = { id: "old", name: "ProGestor", engine: "progestor" as const, panel_url: "https://progestor.net", connected_at: "2026-11-13" };
  const selected = vi.fn();
  const view = render(<PanelMigrationSource server={server} onSelected={selected} />);
  view.rerender(<PanelMigrationSource server={{ ...server, id: "new" }} onSelected={selected} />);
  await screen.findByText("Novo cliente");
  resolveOld?.({ customers: [{ id: "old", username: "old-user", name: "Cliente anterior", screens: "1" }], pages: 2 });
  await waitFor(() => expect(screen.queryByText("Carregando…")).not.toBeInTheDocument());
  expect(screen.queryByText("Cliente anterior")).not.toBeInTheDocument();
  expect(m.read).toHaveBeenCalledTimes(2);
});
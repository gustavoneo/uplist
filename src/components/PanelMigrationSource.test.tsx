import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ read: vi.fn(), prepare: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/panels.functions", () => ({ getPanelCustomers: m.read, prepareSigmaMigration: m.prepare }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[], vi.fn(), true] }));
import { PanelMigrationSource } from "./PanelMigrationSource";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it("loads ProGestor customers automatically and prepares only selected returned M3U URLs", async () => {
  const selected = vi.fn();
  m.read.mockResolvedValue({ customers: [{ id: "one", username: "one", name: "José Silva", screens: "2", expires: "", status: "active", url: "https://old.example/get.php?username=one&password=test" }], pages: 1 });
  render(<PanelMigrationSource server={{ id: "11111111-1111-4111-8111-111111111111", name: "ProGestor", engine: "progestor", panel_url: "https://progestor.net", connected_at: "2026-11-13" }} onSelected={selected} />);
  await screen.findByText(/one ·/);
  expect(screen.getByText("José Silva")).toBeInTheDocument();
  expect(m.read).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("checkbox"));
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
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ authorize: vi.fn(), customers: vi.fn(), servers: vi.fn(), create: vi.fn(), approve: vi.fn(), check: vi.fn(), importLine: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/panels.functions", () => ({ prepareSigmaMigration: m.authorize, getPanelCustomers: m.customers, checkPanelMigration: m.check, importPanelMigration: m.importLine }));
vi.mock("@/lib/sigma-browser", () => ({ sigmaMigration: { servers: m.servers, create: m.create, approve: m.approve }, sigmaServerChange: { customers: m.customers }, readSigmaMigratedPlaylist: vi.fn() }));
vi.mock("@/components/MigrationTVSend", () => ({ MigrationTVSend: () => null }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange, disabled }: { children: React.ReactNode; value: string; onValueChange: (value: string) => void; disabled: boolean }) => <select value={value} disabled={disabled} onChange={(e) => onValueChange(e.target.value)}>{children}</select>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>, SelectTrigger: () => <option value="">Choose</option>, SelectValue: () => null,
  SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) => <option value={value}>{children}</option>,
}));
import { SigmaMigration } from "./SigmaMigration";
import { ProgestorMigration } from "./ProgestorMigration";
const url = "https://old.example/get.php?username=marcelino&password=test";
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("blocks Sigma preparation for a destination duplicate without creating a migration", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.customers.mockResolvedValue({ customers: [{ username: "marcelino" }], lastPage: 1 });
  render(<SigmaMigration connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar listas" }));
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledWith("https://painelx3.digital", "synthetic", 1, "marcelino", "");
  expect(m.create).not.toHaveBeenCalled();
});
it("prepares only the current playlist on Sigma when the destination user is absent", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.customers.mockResolvedValue({ customers: [{ username: "unrelated" }], lastPage: 1 });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  render(<SigmaMigration connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar listas" }));
  await waitFor(() => expect(m.create).toHaveBeenCalledWith("https://painelx3.digital", "synthetic", url));
});
it("blocks ProGestor verification and import for a destination duplicate", async () => {
  m.customers.mockResolvedValue({ customers: [{ username: "marcelino" }], pages: 1 });
  render(<ProgestorMigration connectionId="pro" initialUrls={url} playlistOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar" }));
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledWith({ data: { connectionId: "pro", page: 1, search: "marcelino" } });
  expect(m.check).not.toHaveBeenCalled();
  expect(m.importLine).not.toHaveBeenCalled();
});
it("rechecks Sigma at confirmation and prevents approval if the username appeared meanwhile", async () => {
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.customers.mockResolvedValueOnce({ customers: [], lastPage: 1 })
    .mockResolvedValueOnce({ customers: [{ username: "marcelino" }], lastPage: 1 });
  m.servers.mockResolvedValue([{ id: "s1", name: "Principal", packages: [{ id: "p1", name: "Plano" }] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  render(<SigmaMigration connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar listas" }));
  await screen.findByRole("button", { name: "Revisar migração" });
  fireEvent.change(screen.getAllByRole("combobox")[0] as HTMLElement, { target: { value: "s1" } });
  await waitFor(() => expect(screen.getAllByRole("combobox")[1]).toBeEnabled());
  fireEvent.change(screen.getAllByRole("combobox")[1] as HTMLElement, { target: { value: "p1" } });
  fireEvent.click(screen.getByRole("button", { name: "Revisar migração" }));
  expect(m.approve).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar e migrar" }));
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledTimes(2);
  expect(m.approve).not.toHaveBeenCalled();
});
it("rechecks ProGestor at confirmation without importing a newly existing username", async () => {
  m.customers.mockResolvedValueOnce({ customers: [], pages: 1 })
    .mockResolvedValueOnce({ customers: [{ username: "marcelino" }], pages: 1 });
  m.check.mockResolvedValue({ user: "marcelino", origin: "Antigo", screens: 1, days: 30, cost: 1, message: "" });
  render(<ProgestorMigration connectionId="pro" initialUrls={url} playlistOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar" }));
  await screen.findByRole("button", { name: "Confirmar migração" });
  expect(m.check).toHaveBeenCalledWith({ data: { connectionId: "pro", url } });
  expect(m.importLine).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar migração" }));
  await screen.findByRole("alert");
  expect(m.customers).toHaveBeenCalledTimes(2);
  expect(m.importLine).not.toHaveBeenCalled();
});
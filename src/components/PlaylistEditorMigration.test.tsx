import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ contact: vi.fn(), clients: [] as import("@/lib/clients").Client[], readback: vi.fn(), tvSend: vi.fn(), authorize: vi.fn(), customers: vi.fn(), servers: vi.fn(), create: vi.fn(), approve: vi.fn(), check: vi.fn(), importLine: vi.fn() }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [m.clients, vi.fn(), true] }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/panels.functions", () => ({ prepareSigmaMigration: m.authorize, getPanelCustomers: m.customers, checkPanelMigration: m.check, importPanelMigration: m.importLine }));
vi.mock("@/lib/sigma-browser", () => ({ sigmaMigration: { servers: m.servers, create: m.create, approve: m.approve }, sigmaServerChange: { customers: m.customers }, readSigmaMigratedPlaylist: m.readback, syncSigmaMigrationContact: m.contact }));
vi.mock("@/components/MigrationTVSend", () => ({ MigrationTVSend: (props: unknown) => { m.tvSend(props); return null; } }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange, disabled }: { children: React.ReactNode; value: string; onValueChange: (value: string) => void; disabled: boolean }) => <select value={value} disabled={disabled} onChange={(e) => onValueChange(e.target.value)}>{children}</select>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>, SelectTrigger: () => <option value="">Choose</option>, SelectValue: () => null,
  SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) => <option value={value}>{children}</option>,
}));
import { SigmaMigration } from "./SigmaMigration";
import { ProgestorMigration } from "./ProgestorMigration";
const url = "https://old.example/get.php?username=marcelino&password=test";
afterEach(() => { cleanup(); vi.resetAllMocks(); m.clients = []; });

async function confirmSigma() {
  fireEvent.click(screen.getByRole("button", { name: "Verificar listas" }));
  await screen.findByRole("button", { name: "Revisar migração" });
  fireEvent.change(screen.getAllByRole("combobox")[0] as HTMLElement, { target: { value: "s1" } });
  await waitFor(() => expect(screen.getAllByRole("combobox")[1]).toBeEnabled());
  fireEvent.change(screen.getAllByRole("combobox")[1] as HTMLElement, { target: { value: "p1" } });
  fireEvent.click(screen.getByRole("button", { name: "Revisar migração" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar e migrar" }));
}

it("copies the matched customer's name and phone after approval without repeating migration on contact failure", async () => {
  m.clients = [{ id: "tv", name: "Maria", whatsapp: "+258 84 812 3551", appId: "ibo-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", lastAccess: 0, playlists: [{ id: "old", name: "Old", url, status: "active" }] }];
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.servers.mockResolvedValue([{ id: "s1", name: "Destino", packages: [{ id: "p1", name: "Plano" }] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  m.approve.mockResolvedValue({ url: null, reply: {} });
  m.readback.mockResolvedValue("https://new.example/get.php?username=marcelino&password=new");
  m.contact.mockRejectedValue(new Error("not confirmed"));
  const onMigrated = vi.fn();
  render(<SigmaMigration connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} onMigrated={onMigrated} />);
  await confirmSigma();
  await waitFor(() => expect(m.contact).toHaveBeenCalledWith("https://painelx3.digital", "synthetic", "marcelino", "s1", { name: "Maria", whatsapp: "+258 84 812 3551" }, expect.any(Function)));
  await waitFor(() => expect(m.tvSend).toHaveBeenCalled());
  expect(m.approve).toHaveBeenCalledTimes(1);
});

it("automatically replaces the editor draft after Sigma returns the migrated playlist without a second TV send", async () => {
  const onMigrated = vi.fn();
  const newUrl = "https://new.example/get.php?username=marcelino&password=new";
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  m.servers.mockResolvedValue([{ id: "s1", name: "Destino", packages: [{ id: "p1", name: "Plano" }] }, { id: "s2", name: "Outro", packages: [] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  m.approve.mockResolvedValue({ url: newUrl, reply: {} });
  m.readback.mockResolvedValue(newUrl);
  render(<SigmaMigration connectionId="x3" connectionName="X3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly onMigrated={onMigrated} />);
  expect(onMigrated).not.toHaveBeenCalled();
  await confirmSigma();
  await waitFor(() => expect(onMigrated).toHaveBeenCalledWith(newUrl, "Destino"));
  expect(onMigrated).toHaveBeenCalledTimes(1);
  expect(m.approve).toHaveBeenCalledTimes(1);
  expect(m.tvSend).not.toHaveBeenCalled();
});

it("automatically replaces the editor draft after ProGestor import without a separate TV send", async () => {
  const onMigrated = vi.fn();
  const newUrl = "https://new.example/get.php?username=marcelino&password=new";
  m.customers.mockResolvedValue({ customers: [], pages: 1 });
  m.check.mockResolvedValue({ user: "marcelino", origin: "Antigo", screens: 1, days: 30, cost: 1, message: "" });
  m.importLine.mockResolvedValue({ id: "new", user: "marcelino", cost: 1, balance: 4, url: newUrl });
  render(<ProgestorMigration connectionId="pro" connectionName="ProStreaming" initialUrls={url} playlistOnly onMigrated={onMigrated} />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar" }));
  await screen.findByRole("button", { name: "Confirmar migração" });
  expect(onMigrated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar migração" }));
  await waitFor(() => expect(onMigrated).toHaveBeenCalledWith(newUrl, "ProStreaming"));
  expect(onMigrated).toHaveBeenCalledTimes(1);
  expect(m.importLine).toHaveBeenCalledTimes(1);
  expect(m.tvSend).not.toHaveBeenCalled();
});

it("names a SlimPlus migration after its connection instead of its single IPTV destination", async () => {
  const onMigrated = vi.fn();
  const newUrl = "https://new.example/get.php?username=marcelino&password=new";
  m.authorize.mockResolvedValue({ origin: "https://painelplus.site" });
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  m.servers.mockResolvedValue([{ id: "s1", name: "IPTV", packages: [{ id: "p1", name: "1 mês" }] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  m.approve.mockResolvedValue({ url: newUrl, reply: {} });
  m.readback.mockResolvedValue(newUrl);
  render(<SigmaMigration connectionId="slim" connectionName="SlimPlus" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly onMigrated={onMigrated} />);
  await confirmSigma();
  await waitFor(() => expect(onMigrated).toHaveBeenCalledWith(newUrl, "SlimPlus"));
});

it("keeps standalone migration results explicit instead of automatically updating an editor", async () => {
  const onMigrated = vi.fn();
  const newUrl = "https://new.example/get.php?username=marcelino&password=new";
  m.check.mockResolvedValue({ user: "marcelino", origin: "Antigo", screens: 1, days: 30, cost: 1, message: "" });
  m.importLine.mockResolvedValue({ id: "new", user: "marcelino", cost: 1, balance: 4, url: newUrl });
  render(<ProgestorMigration connectionId="pro" connectionName="ProStreaming" initialUrls={url} onMigrated={onMigrated} />);
  fireEvent.click(screen.getByRole("button", { name: "Verificar" }));
  await screen.findByRole("button", { name: "Confirmar migração" });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar migração" }));
  const use = await screen.findByRole("button", { name: /Usar nova lista/ });
  expect(onMigrated).not.toHaveBeenCalled();
  expect(m.tvSend).toHaveBeenCalled();
  fireEvent.click(use);
  expect(onMigrated).toHaveBeenCalledWith(newUrl, "ProStreaming");
});

it("retains the old editor draft when Sigma accepts approval but does not return a new playlist", async () => {
  const onMigrated = vi.fn();
  m.authorize.mockResolvedValue({ origin: "https://painelx3.digital" });
  m.customers.mockResolvedValue({ customers: [], lastPage: 1 });
  m.servers.mockResolvedValue([{ id: "s1", name: "Destino", packages: [{ id: "p1", name: "Plano" }] }]);
  m.create.mockResolvedValue({ batchId: "b1", items: [{ id: "i1", username: "marcelino", credits: "1", status: "ready" }] });
  m.approve.mockResolvedValue({ url: null, reply: {} });
  m.readback.mockResolvedValue(null);
  render(<SigmaMigration connectionId="x3" session={{ token: "synthetic", balance: "5" }} initialUrls={url} playlistOnly onMigrated={onMigrated} />);
  await confirmSigma();
  await screen.findByRole("alert");
  expect(onMigrated).not.toHaveBeenCalled();
  expect(m.approve).toHaveBeenCalledTimes(1);
});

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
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
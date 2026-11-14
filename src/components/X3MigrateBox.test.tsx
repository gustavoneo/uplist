import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ settings: [] as { area: string; enabled: boolean }[], permissions: [] as { area: string; enabled: boolean }[], workspace: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useRouteContext: () => ({ user: { id: "owner" } }) }));
vi.mock("@/components/AdministrativeAccess", () => ({ useAdministrativeAccess: () => ({ master: false, settings: m.settings, permissions: m.permissions }) }));
vi.mock("@/components/PanelWorkspace", () => ({ PanelWorkspace: (props: { mode: string; initialUrl: string; onMigrated: (url: string, name: string) => void }) => {
  m.workspace(props);
  return <button onClick={() => props.onMigrated("https://new.example/get.php?username=new", "Destino")}>Usar resultado</button>;
} }));
import { X3MigrateBox } from "./X3MigrateBox";
afterEach(() => { cleanup(); vi.clearAllMocks(); m.permissions = []; m.settings = []; });
it("opens cross-panel import with the current playlist without requiring server-change access", () => {
  m.permissions = [{ area: "migracao", enabled: true }, { area: "paineis", enabled: true }];
  const onMigrated = vi.fn();
  const url = "https://old.example/get.php?username=old&password=fixture";
  render(<X3MigrateBox url={url} onMigrated={onMigrated} />);
  expect(screen.queryByRole("button", { name: "Troca de Servidor" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Migração entre painéis" }));
  expect(m.workspace).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "import", initialUrl: url }));
  expect(onMigrated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Usar resultado" }));
  expect(onMigrated).toHaveBeenCalledWith("https://new.example/get.php?username=new", "Destino");
  expect(screen.queryByRole("button", { name: "Usar resultado" })).not.toBeInTheDocument();
});
it("does not expose imports to an account granted only internal changes", () => {
  m.permissions = [{ area: "painel-x3", enabled: true }, { area: "paineis", enabled: true }];
  render(<X3MigrateBox url="https://old.example/get.php?username=old" onMigrated={vi.fn()} />);
  expect(screen.queryByRole("button", { name: "Migração entre painéis" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Troca de Servidor" }));
  expect(m.workspace).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "change" }));
});
it("opens migration for a migration-only grant because panels are open by default", () => {
  m.permissions = [{ area: "migracao", enabled: true }];
  render(<X3MigrateBox url="https://old.example/get.php?username=old" onMigrated={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Migração entre painéis" }));
  expect(m.workspace).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "import" }));
});
it("requires panel access before opening migration when panels are blocked for the account", () => {
  m.permissions = [{ area: "migracao", enabled: true }, { area: "paineis", enabled: false }];
  render(<X3MigrateBox url="https://old.example/get.php?username=old" onMigrated={vi.fn()} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(m.workspace).not.toHaveBeenCalled();
});
it("requires panel access before opening migration when panels are shut down globally", () => {
  m.permissions = [{ area: "migracao", enabled: true }];
  m.settings = [{ area: "paineis", enabled: false }];
  render(<X3MigrateBox url="https://old.example/get.php?username=old" onMigrated={vi.fn()} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(m.workspace).not.toHaveBeenCalled();
});
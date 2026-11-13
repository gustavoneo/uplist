import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";

vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange }: { children: ReactNode; value: string; onValueChange: (value: string) => void }) => <select aria-label="Selecionar usuário" value={value} onChange={(event) => onValueChange(event.target.value)}>{children}</select>,
  SelectTrigger: () => <option value="">Selecionar conta</option>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ children, value }: { children: ReactNode; value: string }) => <option value={value}>{children}</option>,
}));
import { MasterAccountControls } from "./MasterInsights";

afterEach(cleanup);
it("saves enable, disable and reset for only the selected account's server-change permission", async () => {
  const save = vi.fn();
  const accountId = "11111111-1111-4111-8111-111111111111";
  function Controls() {
    const [permissions, setPermissions] = useState<{ user_id: string; area: string; enabled: boolean }[]>([]);
    return <MasterAccountControls
      accounts={[{ id: accountId, email: "fixture@example.test", createdAt: "2026-11-13", phoneVerified: true }]}
      settings={[]} permissions={permissions} masterId="master" busy={false}
      onSave={async (userId, area, enabled) => {
        save(userId, area, enabled);
        setPermissions(enabled === null ? [] : [{ user_id: userId, area, enabled }]);
      }}
    />;
  }
  render(<Controls />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: accountId } });
  fireEvent.click(screen.getByRole("switch", { name: "Troca de Servidor" }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(accountId, "painel-x3", true));
  fireEvent.click(screen.getByRole("switch", { name: "Troca de Servidor" }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(accountId, "painel-x3", false));
  fireEvent.click(screen.getByRole("button", { name: "Restaurar padrão de Troca de Servidor" }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(accountId, "painel-x3", null));
  expect(save).toHaveBeenCalledTimes(3);
});
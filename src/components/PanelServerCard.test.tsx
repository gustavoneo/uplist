import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PanelServerCard } from "./PanelServerCard";
import type { PanelServer } from "@/lib/panels";

const server = { id: "x3", name: "Painel X3", engine: "sigma", panel_url: "https://painelx3.digital", connected_at: null } as PanelServer;
afterEach(cleanup);
it("submits a manual token only through the token callback and clears the draft", async () => {
  const onConnect = vi.fn(); const onConnectToken = vi.fn().mockResolvedValue(undefined);
  render(<PanelServerCard server={server} busy={false} onConnect={onConnect} onConnectToken={onConnectToken} onOpen={vi.fn()} onRefresh={vi.fn()} onDisconnect={vi.fn()} onRemove={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Conectar com token" }));
  fireEvent.change(screen.getByLabelText("Token da sessão"), { target: { value: "1|synthetic-manual" } });
  fireEvent.click(screen.getByRole("button", { name: "Conectar conta" }));
  await waitFor(() => expect(onConnectToken).toHaveBeenCalledWith("1|synthetic-manual"));
  await waitFor(() => expect(screen.getByLabelText("Token da sessão")).toHaveValue(""));
  expect(onConnect).not.toHaveBeenCalled();
});
it("discards a password username draft after connecting another account by token", async () => {
  const props = { server, busy: false, onConnect: vi.fn(), onConnectToken: vi.fn().mockResolvedValue(undefined), onOpen: vi.fn(), onRefresh: vi.fn(), onDisconnect: vi.fn(), onRemove: vi.fn() };
  const view = render(<PanelServerCard {...props} />);
  fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: "old-account" } });
  fireEvent.click(screen.getByRole("button", { name: "Conectar com token" }));
  fireEvent.change(screen.getByLabelText("Token da sessão"), { target: { value: "1|synthetic-new" } });
  fireEvent.click(screen.getByRole("button", { name: "Conectar conta" }));
  await waitFor(() => expect(screen.getByLabelText("Token da sessão")).toHaveValue(""));
  view.rerender(<PanelServerCard {...props} session={{ token: "1|synthetic-new", username: "new-account", balance: "12" }} />);
  expect(screen.getByText("new-account")).toBeInTheDocument();
  expect(screen.queryByText("old-account")).not.toBeInTheDocument();
});
function setup(onConnect = vi.fn().mockResolvedValue(undefined)) {
  const onOpen = vi.fn();
  render(<PanelServerCard server={server} busy={false} onConnect={onConnect} onOpen={onOpen} onRefresh={vi.fn()} onDisconnect={vi.fn()} onRemove={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: " recargaspro " } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "synthetic-password" } });
  return { onConnect, onOpen };
}
it("connects directly from the named card and clears its transient password", async () => {
  const { onConnect, onOpen } = setup();
  fireEvent.click(screen.getByRole("button", { name: "Conectar conta" }));
  await waitFor(() => expect(onConnect).toHaveBeenCalledWith("recargaspro", "synthetic-password"));
  await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveValue(""));
  expect(onConnect).toHaveBeenCalledTimes(1);
  expect(onOpen).not.toHaveBeenCalled();
});
it("clears the password even after a rejected connection without replaying login", async () => {
  const onConnect = vi.fn().mockRejectedValue(new Error("Sessão recusada"));
  setup(onConnect);
  fireEvent.click(screen.getByRole("button", { name: "Conectar conta" }));
  await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveValue(""));
  expect(onConnect).toHaveBeenCalledTimes(1);
});
it("CineHUB accepts credentials through the shared named-card login", async () => {
  const onConnect = vi.fn().mockResolvedValue(undefined);
  render(<PanelServerCard server={{ ...server, name: "CineHUB", panel_url: "https://painelcinehub.top" }} busy={false} onConnect={onConnect} onOpen={vi.fn()} onRefresh={vi.fn()} onDisconnect={vi.fn()} onRemove={vi.fn()} />);
  expect(screen.getByLabelText("Usuário")).toBeEnabled();
  expect(screen.getByLabelText("Senha")).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Usuário"), { target: { value: "test" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "synthetic-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Conectar conta" }));
  await waitFor(() => expect(onConnect).toHaveBeenCalledWith("test", "synthetic-password"));
  expect(onConnect).toHaveBeenCalledTimes(1);
});

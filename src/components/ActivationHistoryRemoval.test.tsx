import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { ActivationHistoryRemoval } from "./ActivationHistoryRemoval";
it("individual removal awaits confirmation and sends only that entry ID", async () => {
  const remove = vi.fn().mockResolvedValue(undefined);
  render(<ActivationHistoryRemoval ids={["sale-a"]} onRemove={remove} />);
  fireEvent.click(screen.getByRole("button", { name: "Apagar ativação do histórico" }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^Apagar$/ }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith(["sale-a"]));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  cleanup();
});
it("clear history sends the full supplied set, not just a filtered row", async () => {
  const remove = vi.fn().mockResolvedValue(undefined);
  render(<ActivationHistoryRemoval all ids={["sale-a", "legacy-b"]} onRemove={remove} />);
  fireEvent.click(screen.getByRole("button", { name: "Apagar todo o histórico" }));
  fireEvent.click(screen.getByRole("button", { name: /^Apagar$/ }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith(["sale-a", "legacy-b"]));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  cleanup();
});
it("cancelling the dialog never removes any entries", () => {
  const remove = vi.fn();
  render(<ActivationHistoryRemoval all ids={["sale-a"]} onRemove={remove} />);
  fireEvent.click(screen.getByRole("button", { name: "Apagar todo o histórico" }));
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(remove).not.toHaveBeenCalled();
  cleanup();
});

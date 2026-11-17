import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import type { OwnDns } from "@/lib/own-dns";

const mocks = vi.hoisted(() => ({ save: vi.fn(), ready: true, items: [] as OwnDns[] }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [mocks.items, mocks.save, mocks.ready] }));
vi.mock("@/hooks/use-trial", () => ({ usePlan: () => ({ id: "premium" }) }));
import { Route } from "./dns-propria";

beforeEach(() => {
  mocks.ready = true;
  mocks.items = [{ id: "one", name: "Orion", url: "http://old.example" }, { id: "two", name: "Outro", url: "http://other.example" }];
  mocks.save.mockReset().mockResolvedValue(true);
});
afterEach(cleanup);
function openEdit() {
  const Page = Route.options.component as ComponentType;
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Editar DNS Orion" }));
  return within(screen.getByRole("dialog"));
}
it("edits name and DNS under the same ID without changing another saved DNS", async () => {
  const dialog = openEdit();
  fireEvent.change(dialog.getByRole("textbox", { name: "Servidor" }), { target: { value: " Novo servidor " } });
  fireEvent.change(dialog.getByRole("textbox", { name: "DNS" }), { target: { value: "https://new.example:8080/" } });
  fireEvent.click(dialog.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  const update = mocks.save.mock.calls[0]?.[0] as (items: OwnDns[]) => OwnDns[];
  expect(update(mocks.items)).toEqual([{ id: "one", name: "Novo servidor", url: "https://new.example:8080" }, mocks.items[1]]);
});
it("rejects a duplicate DNS belonging to another entry", () => {
  const dialog = openEdit();
  fireEvent.change(dialog.getByRole("textbox", { name: "DNS" }), { target: { value: "http://other.example/" } });
  fireEvent.click(dialog.getByRole("button", { name: "Salvar alterações" }));
  expect(mocks.save).not.toHaveBeenCalled();
});
it("cancel does not persist the draft", () => {
  const dialog = openEdit();
  fireEvent.change(dialog.getByRole("textbox", { name: "DNS" }), { target: { value: "http://new.example" } });
  fireEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
  expect(mocks.save).not.toHaveBeenCalled();
});
it("keeps editing disabled until authoritative DNS data loads", () => {
  mocks.ready = false;
  const Page = Route.options.component as ComponentType;
  render(<Page />);
  expect(screen.getByRole("button", { name: "Editar DNS Orion" })).toBeDisabled();
});
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MasterOverview } from "./MasterOverview";
it("opens each existing client filter without activating or renewing a client", () => {
  const onAccounts = vi.fn();
  render(<MasterOverview accounts={[]} orders={[]} onAccounts={onAccounts} onOrders={vi.fn()} />);
  screen.getAllByRole("button", { name: "Ver clientes" }).forEach(button => fireEvent.click(button));
  expect(onAccounts.mock.calls).toEqual([["trial"], ["pending"], ["expired"], ["due"]]);
});
it("opens existing pending orders without requesting a new payment", () => {
  const onOrders = vi.fn();
  render(<MasterOverview accounts={[]} orders={[{ status: "pending", amount_cents: 7500, credits_count: 5 }]} onAccounts={vi.fn()} onOrders={onOrders} />);
  expect(onOrders).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ver pedidos" }));
  expect(onOrders).toHaveBeenCalledTimes(1);
});
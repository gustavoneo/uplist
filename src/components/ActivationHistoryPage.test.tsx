import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: import("react").ReactNode }) => <a>{children}</a> }));
import { ActivationHistoryPage } from "./ActivationHistoryPage";
it("opens a receipt with the saved customer details without creating an activation", () => {
  const entries = [{ id: "verified-a", appName: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", customerName: "Alice", customerPhone: "+258 84 812 3551", activatedAt: "2026-11-20T00:00:00Z", salePrice: 11 }];
  render(<ActivationHistoryPage entries={entries} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar ativação" }), { target: { value: "Alice" } });
  fireEvent.click(screen.getByRole("button", { name: "Comprovante de ativação" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Alice");
  expect(screen.getByRole("dialog")).toHaveTextContent("+258 84 812 3551");
  expect(screen.getByRole("dialog")).toHaveTextContent("AA:BB:CC:DD:EE:FF");
  expect(entries).toHaveLength(1);
});
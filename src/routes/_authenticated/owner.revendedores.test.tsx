import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ ...options, useRouteContext: () => ({ user: { id: "fixture" } }) }), Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/reseller.functions", () => ({
  getOwnerResellers: async () => ({
    masters: [{ id: "m", email: "parceiro@example.test", name: "Parceiro de exemplo", phone: "11911113118", status: "active", balance: 30, createdAt: "2026-11-18", resellers: 2 }],
    accounts: [{ id: "a", email: "cliente@example.test", masterEmail: "parceiro@example.test", plan: "start", status: "active", validUntil: "2027-01-01" }],
    transactions: [{ id: "t", amount: 30, balance_after: 30, operation: "purchase", description: "Compra de créditos", created_at: "2026-11-18", masterEmail: "parceiro@example.test" }],
    orders: [{ id: "o", credits_count: 30, amount_cents: 45000, status: "paid", created_at: "2026-11-18", masterEmail: "parceiro@example.test" }],
    invites: [{ id: "i", master_email: "parceiro@example.test", invitee_email: "convidado@example.test", status: "pending", created_at: "2026-11-18", expires_at: "2026-11-25" }],
  }),
  listMasterRegistrationInvites: async () => [], createMasterRegistrationInvite: vi.fn(), cancelMasterRegistrationInvite: vi.fn(), removeRegistrationInvite: vi.fn(),
  adjustMasterCredits: vi.fn(), createResellerMaster: vi.fn(), deleteResellerMaster: vi.fn(), setResellerMasterStatus: vi.fn(), confirmMasterCreditOrder: vi.fn(), editResellerMasterContact: vi.fn(), editCreditTransaction: vi.fn(),
}));
import { Route } from "./owner.revendedores";
it("preserves Owner directory filtering and captures populated resale tabs", async () => {
  const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  await screen.findByRole("heading", { name: "Revendedores" });
  mkdirSync("/tmp/browser/resale-polish", { recursive: true });
  for (const tab of ["Visão geral", "Masters", "Clientes", "Movimentações", "Compras", "Convites"]) {
    fireEvent.mouseDown(screen.getByRole("tab", { name: tab })); fireEvent.click(screen.getByRole("tab", { name: tab }));
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    writeFileSync(`/tmp/browser/resale-polish/owner-${tab}.html`, document.body.innerHTML);
  }
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Clientes" })); fireEvent.click(screen.getByRole("tab", { name: "Clientes" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar clientes" }), { target: { value: "absent@example.test" } });
  expect(screen.queryByText("cliente@example.test")).not.toBeInTheDocument();
});
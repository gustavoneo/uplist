import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ ...options, useRouteContext: () => ({ user: { id: "fixture" } }) }), Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
const mocks = vi.hoisted(() => ({ adjust: vi.fn(async () => ({ balance: 5 })), price: null as number | null, savePrice: vi.fn(async ({ data }: { data: { masterId: string; unitPriceCents: number | null } }) => { mocks.price = data.unitPriceCents; return { ok: true }; }) }));
vi.mock("@/lib/reseller.functions", () => ({
  getOwnerResellers: async () => ({
    masters: [{ id: "00000000-0000-4000-8000-000000000002", customCreditUnitPriceCents: mocks.price, parentMasterId: null, email: "parceiro@example.test", name: "Parceiro de exemplo", phone: "11911113118", status: "active", balance: 30, createdAt: "2026-11-18", resellers: 2 }, { id: "sub", parentMasterId: "00000000-0000-4000-8000-000000000002", customCreditUnitPriceCents: null, email: "julio@example.test", name: "Júlio", parentName: "Willian", status: "active", balance: 0, createdAt: "2026-11-18", resellers: 1 }],
    accounts: [{ id: "a", email: "cliente@example.test", masterEmail: "parceiro@example.test", plan: "start", status: "active", validUntil: "2027-01-01" }],
    transactions: [{ id: "t", amount: 30, balance_after: 30, operation: "purchase", description: "Compra de créditos", created_at: "2026-11-18", masterEmail: "parceiro@example.test" }],
    orders: [{ id: "o", credits_count: 30, amount_cents: 45000, status: "paid", created_at: "2026-11-18", masterEmail: "parceiro@example.test" }],
    invites: [{ id: "i", master_email: "parceiro@example.test", invitee_email: "convidado@example.test", status: "pending", created_at: "2026-11-18", expires_at: "2026-11-25" }],
  }),
  listMasterRegistrationInvites: async () => [], createMasterRegistrationInvite: vi.fn(), cancelMasterRegistrationInvite: vi.fn(), removeRegistrationInvite: vi.fn(),
  adjustMasterCredits: mocks.adjust, createResellerMaster: vi.fn(), deleteResellerMaster: vi.fn(), setResellerMasterStatus: vi.fn(), confirmMasterCreditOrder: vi.fn(), editResellerMasterContact: vi.fn(), editCreditTransaction: vi.fn(),
  setMasterCreditPrice: mocks.savePrice,
}));
import { Route } from "./owner.revendedores";
it("preserves Owner directory filtering and captures populated resale tabs", async () => {
  const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  await screen.findByRole("tab", { name: "Masters" });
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
it("Owner recharges the selected sub-revenda with an optional empty description", async () => {
  mocks.adjust.mockClear();
  const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  const tab = await screen.findByRole("tab", { name: "Sub-revendas" });
  fireEvent.mouseDown(tab); fireEvent.click(tab);
  fireEvent.click(await screen.findByRole("button", { name: "Créditos" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Quantidade" }), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar ajuste" }));
  await waitFor(() => expect(mocks.adjust).toHaveBeenCalledWith({ data: { masterId: "sub", amount: 5, description: "", requestId: expect.any(String) } }));
});
it("Owner saves and reopens a per-Master price, then restores the default", async () => {
  mocks.price = null;
  mocks.savePrice.mockClear();
  const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  const tab = await screen.findByRole("tab", { name: "Masters" });
  fireEvent.mouseDown(tab); fireEvent.click(tab);
  fireEvent.click(await screen.findByRole("button", { name: "Preço do crédito de parceiro@example.test" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Valor de 1 crédito (R$)" }), { target: { value: "10,00" } });
  mkdirSync("/tmp/browser/master-credit-price", { recursive: true });
  writeFileSync("/tmp/browser/master-credit-price/dialog.html", document.body.innerHTML);
  fireEvent.click(screen.getByRole("button", { name: "Salvar preço" }));
  await waitFor(() => expect(mocks.savePrice).toHaveBeenCalledWith({ data: { masterId: "00000000-0000-4000-8000-000000000002", unitPriceCents: 1000 } }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Preço do crédito de parceiro@example.test" }));
  expect(screen.getByRole("textbox", { name: "Valor de 1 crédito (R$)" })).toHaveValue("10,00");
  fireEvent.click(screen.getByRole("button", { name: "Usar preço padrão" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar preço" }));
  await waitFor(() => expect(mocks.savePrice).toHaveBeenLastCalledWith({ data: { masterId: "00000000-0000-4000-8000-000000000002", unitPriceCents: null } }));
});
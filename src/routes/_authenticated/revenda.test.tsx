import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
const mocks = vi.hoisted(() => ({ profile: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({
    ...options,
    useRouteContext: () => ({ user: { id: "test" } }),
  }),
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  Navigate: ({ to }: { to: string }) => {
    mocks.navigate(to);
    return null;
  },
}));
vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: (fn: unknown) => fn };
});
vi.mock("@/lib/mercado-pago.functions", () => ({ createCreditPix: vi.fn(), resumeCreditPix: vi.fn(), checkCreditPix: vi.fn() }));
vi.mock("@/lib/master-pix.functions", () => ({
  getMasterPixSettings: async () => ({ enabled: false, price_start_cents: null, price_pro_cents: null, price_master_cents: null, token_hint: null, plan_benefits: {} }),
  saveMasterPixSettings: vi.fn(),
  getMasterWhatsapp: async () => ({ phone: null }),
  saveMasterWhatsapp: vi.fn(),
  getClientPixOptions: async () => null,
  createClientPix: vi.fn(),
  checkClientPix: vi.fn(),
}));
vi.mock("@/lib/reseller.functions", () => ({
  editResellerClientContact: vi.fn(),
  removeResellerClient: vi.fn(),
  getMasterReferrals: async () => ({ code: "fixture", clients: [] }),
  getResellerProfile: mocks.profile,
  getMasterPanel: async () => ({
    status: "active",
    balance: 10,
    accounts: [
      {
        id: "a",
        name: "Cliente de exemplo",
        email: "cliente.comercial@example.test",
        phone: "11911113118",
        plan: "start",
        status: "active",
        validUntil: "2027-01-01",
      },
    ],
    transactions: [
      {
        id: "t",
        amount: -1,
        balance_after: 10,
        operation: "activation",
        description: "Ativação do cliente de exemplo",
        created_at: "2026-11-18T06:00:00Z",
      },
    ],
    orders: [
      {
        id: "o",
        credits_count: 5,
        amount_cents: 7500,
        status: "pending",
        created_at: "2026-11-18",
      },
    ],
  }),
  listResellerInvites: async () => ({
    sent: [
      {
        id: "i",
        invitee_email: "parceiro.comercial@example.test",
        status: "pending",
        created_at: "2026-11-18",
        expires_at: "2026-11-25",
      },
    ],
    received: [],
  }),
  listResellerRegistrationLinks: async () => [
    {
      id: "l",
      invited_email: null,
      status: "pending",
      created_at: "2026-11-18",
      expires_at: "2026-11-25",
    },
  ],
  activateReseller: vi.fn(),
  cancelResellerInvite: vi.fn(),
  getMyResellerAccount: vi.fn(),
  respondResellerInvite: vi.fn(),
  sendResellerInvite: vi.fn(),
  requestMasterCredits: vi.fn(),
  createResellerRegistrationLink: vi.fn(),
  cancelResellerRegistrationLink: vi.fn(),
  removeRegistrationInvite: vi.fn(),
}));
import { Route } from "./revenda";
const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
const mount = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Page />
    </QueryClientProvider>,
  );
it("redirects a linked Master client away from the management panel", async () => {
  mocks.profile.mockResolvedValue({ master: null, reseller: true });
  mount();
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/"));
});
it("keeps a commercial Master in its management panel", async () => {
  mocks.profile.mockResolvedValue({ master: { id: "m" }, reseller: false });
  mount();
  await screen.findByRole("heading", { name: "UpLIST Revenda" });
  expect(screen.getAllByRole("button", { name: "Convidar cliente" })[0]).toBeEnabled();
  // Capture isolated populated views for browser layout inspection; not production-account verification.
  mkdirSync("/tmp/browser/master-mobile", { recursive: true });
  for (const label of ["Visão geral", "Clientes", "Convites", "Créditos", "Extrato", "Configurações"]) {
    fireEvent.mouseDown(screen.getByRole("tab", { name: label }));
    fireEvent.click(screen.getByRole("tab", { name: label }));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 50));
    });
    writeFileSync(`/tmp/browser/master-mobile/${label}.html`, document.body.innerHTML);
  }
});

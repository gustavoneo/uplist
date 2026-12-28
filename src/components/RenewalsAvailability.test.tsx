import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
const m = vi.hoisted(() => ({ create: vi.fn(), check: vi.fn(), options: { renewals_enabled: false, plans: [], pending: { id: "old-order", plan: "start" } } }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/renewals.functions", () => ({ admitRenewal: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: m.options, isPending: false, isError: false }), useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@/lib/master-pix.functions", () => ({ getClientPixOptions: vi.fn(), createClientPix: m.create, checkClientPix: m.check }));
vi.mock("./CreditPixDialog", () => ({ CreditPixDialog: () => null }));
vi.mock("./ClientPlanCards", () => ({ ClientPlanCards: () => <button>Gerar Pix de renovação</button> }));
import { RenewalsContext } from "./RenewalsAvailability";
import { ClientPixRenewal } from "./ClientPixRenewal";
import { MySubscription } from "./MySubscription";
beforeEach(() => { vi.clearAllMocks(); m.options.renewals_enabled = false; m.check.mockResolvedValue({ status: "paid", fulfilled: false }); });
afterEach(cleanup);
it("hides new checkout but retains consultation of an old payment", async () => {
  render(<RenewalsContext.Provider value={false}><ClientPixRenewal /></RenewalsContext.Provider>);
  expect(screen.queryByRole("button", { name: "Gerar Pix de renovação" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Consultar pagamento anterior" }));
  await waitFor(() => expect(m.check).toHaveBeenCalledWith({ data: { orderId: "old-order" } }));
  expect(m.create).not.toHaveBeenCalled();
});
it("keeps validity visible and disables advance payment in My Subscription", () => {
  render(<RenewalsContext.Provider value={false}><MySubscription open onOpenChange={vi.fn()} license={{ valid: true, status: "active", expires_at: "2027-01-28T12:00:00Z", renew_url: "https://painel.forgent.pro/assinatura/a", renewals_enabled: false, token: null, offline: false, trial: false, model: "direct", message: "", plan_name: "UpLIST Pro" }} /></RenewalsContext.Provider>);
  expect(screen.getByRole("button", { name: "Gerenciar Plano / Adiantar Pagamento" })).toBeDisabled();
  expect(screen.getByText(/Validade: até/)).toBeInTheDocument();
  mkdirSync("/tmp/browser/renewal-visual", { recursive: true });
  writeFileSync("/tmp/browser/renewal-visual/markup.html", document.body.innerHTML);
});
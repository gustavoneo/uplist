import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ActivationSale } from "@/lib/activation-sale";

const m = vi.hoisted(() => ({ check: vi.fn(), submit: vi.fn(), refresh: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/activation-sale.functions", () => ({ checkActivationSalePix: m.check, readActivationSales: vi.fn() }));
vi.mock("@/lib/gerencia-clientes.functions", () => ({ createGerenciaActivation: m.submit, readGerenciaOrders: vi.fn(), refreshGerenciaActivation: m.refresh }));
vi.mock("@/lib/activation-order.functions", () => ({ hideActivationOrder: vi.fn() }));
import { ActivationSaleDetails } from "./ActivationSaleOrders";

const sale: ActivationSale = { id: "sale-a", app_name: "BOB PLAYER", app_slug: "bob-player", mac: "AA:BB:CC:DD:EE:FF", customer_name: "Alice", customer_phone: "21999991234", amount_cents: 1600, status: "pending", pix_code: "sale-pix", expires_at: "2099-01-01T00:00:00Z", supplier_order_id: null };
beforeEach(() => { vi.clearAllMocks(); m.check.mockResolvedValue(sale); });
function show(value: ActivationSale, ownerActions = true) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ActivationSaleDetails sale={value} ownerActions={ownerActions} /></QueryClientProvider>);
}
it("does not send a supplier order before the sale Pix is paid", async () => {
  show(sale);
  await waitFor(() => expect(m.check).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "Gerar pagamento do fornecedor" })).toBeNull();
  expect(m.submit).not.toHaveBeenCalled();
});
it("requires an explicit Owner action after payment and displays the returned supplier payment", async () => {
  const paid = { ...sale, status: "paid" };
  m.check.mockResolvedValue(paid);
  m.submit.mockResolvedValue({ id: "supplier-a", supplier_id: null, payment_status: "PENDING", activation_status: "PENDING", pix_code: "supplier-pix", amount: 11 });
  show(paid);
  expect(m.submit).not.toHaveBeenCalled();
  const button = await screen.findByRole("button", { name: "Gerar pagamento do fornecedor" });
  fireEvent.click(button); fireEvent.click(button);
  await waitFor(() => expect(m.submit).toHaveBeenCalledTimes(1));
  expect(m.submit).toHaveBeenCalledWith({ data: expect.objectContaining({ appSlug: "bob-player", fields: expect.objectContaining({ mac: "AA:BB:CC:DD:EE:FF" }) }) });
  expect(await screen.findByText("supplier-pix")).toBeInTheDocument();
});
it("never offers supplier operations in the customer-facing payment", async () => {
  const paid = { ...sale, status: "paid" };
  m.check.mockResolvedValue(paid);
  show(paid, false);
  await waitFor(() => expect(m.check).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "Gerar pagamento do fornecedor" })).toBeNull();
  expect(m.submit).not.toHaveBeenCalled();
});
it("uses verified activation returned from sale checks without supplier operations", async () => {
  m.check.mockResolvedValue({ ...sale, status: "paid", activated: true });
  show(sale, false);
  await waitFor(() => expect(m.check).toHaveBeenCalled());
  expect(await screen.findByText("Pagamento recebido · app ativado")).toBeInTheDocument();
  expect(m.submit).not.toHaveBeenCalled();
});
it("offers Owner explicit replacement of a cancelled supplier order without charging the sale again", async () => {
  const paid = { ...sale, status: "paid", supplier_order_id: "old", supplierPaymentStatus: "CANCELLED" };
  m.check.mockResolvedValue(paid);
  m.submit.mockResolvedValue({ id: "new", supplier_id: null, payment_status: "PENDING", activation_status: "PENDING", amount: 11, pix_code: null });
  show(paid);
  fireEvent.click(await screen.findByRole("button", { name: "Gerar novo pedido no Gerencia Clientes" }));
  await waitFor(() => expect(m.submit).toHaveBeenCalledTimes(1));
});it("offers the supplier payment link when the order has no Pix code", async () => {
  const paid = { ...sale, status: "paid" };
  m.check.mockResolvedValue(paid);
  m.submit.mockResolvedValue({ id: "supplier-b", supplier_id: null, payment_status: "PENDING", activation_status: "PENDING", pix_code: null, pix_qr_code: null, payment_url: "https://checkout.infinitepay.io/loja/abc", amount: 11.5 });
  show(paid);
  fireEvent.click(await screen.findByRole("button", { name: "Gerar pagamento do fornecedor" }));
  const link = await screen.findByRole("link", { name: "Pagar fornecedor na InfinitePay" });
  expect(link.getAttribute("href")).toBe("https://checkout.infinitepay.io/loja/abc");
  expect(link.getAttribute("target")).toBe("_blank");
});

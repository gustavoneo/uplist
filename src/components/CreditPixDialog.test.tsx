import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/mercado-pago.functions", () => ({ checkCreditPix: mocks.read }));
import { CreditPixDialog } from "./CreditPixDialog";
const code = "00020126360014BR.GOV.BCB.PIX0114fixture-public520400005303986540575.005802BR5913UPLIST TESTE6009SAO PAULO62070503***6304ABCD";
const initial = { orderId: "fixture-order", credits: 5, amountCents: 7500, status: "pending" as const, code, expiresAt: new Date(Date.now() + 1800000).toISOString() };
it("copies the entire provider payload unchanged", async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
  render(<CreditPixDialog initial={initial} onClose={vi.fn()} onPaid={vi.fn()} />);
  mkdirSync("/tmp/browser/master-payment", { recursive: true });
  writeFileSync("/tmp/browser/master-payment/pix.html", document.body.innerHTML);
  fireEvent.click(screen.getByRole("button", { name: "Copiar código Pix" }));
  await waitFor(() => expect(copy).toHaveBeenCalledWith(code));
});
it("announces credits only after the authenticated payment consultation returns paid", async () => {
  const paid = vi.fn();
  mocks.read.mockResolvedValue({ ...initial, status: "paid" });
  render(<CreditPixDialog initial={initial} onClose={vi.fn()} onPaid={paid} />);
  expect(paid).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Consultar pagamento" }));
  await waitFor(() => expect(paid).toHaveBeenCalledTimes(1));
  expect(mocks.read).toHaveBeenCalledWith({ data: { orderId: "fixture-order" } });
});
it("shows a recorded but unfulfilled subscription payment without claiming renewal", () => {
  render(<CreditPixDialog initial={{ ...initial, status: "paid", fulfilled: false, fulfillmentMessage: "Pagamento registrado. Seu plano não foi renovado; fale com seu Master." }} onClose={vi.fn()} onPaid={vi.fn()} />);
  expect(screen.getByText("Pagamento registrado. Seu plano não foi renovado; fale com seu Master.")).toBeInTheDocument();
  expect(screen.queryByText("Créditos adicionados à sua carteira.")).not.toBeInTheDocument();
});
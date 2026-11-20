import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({ read: vi.fn(), create: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/gerencia-clientes.functions", () => ({ createGerenciaActivation: m.create, readGerenciaOrders: vi.fn(), refreshGerenciaActivation: vi.fn() }));
vi.mock("@/lib/activation-sale.functions", () => ({ createActivationSalePix: m.create, checkActivationSalePix: vi.fn(), readActivationSales: vi.fn() }));
vi.mock("@/lib/activation-order.functions", () => ({ hideActivationOrder: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: async () => ({ data: { user: { id: "a" } } }) } } }));
vi.mock("@/lib/client-directory.functions", () => ({ readClientDirectory: m.read }));
import { ActivationPurchaseDialog } from "./ActivationPurchaseDialog";
it("selects an existing customer phone while retaining the entered device MAC and blocked purchase", async () => {
  m.read.mockResolvedValue({ groups: [{ key: "a", name: "Alice Silva", whatsapp: "21999991234", apps: [] }] });
  render(<QueryClientProvider client={new QueryClient()}><ActivationPurchaseDialog app={{ slug: "bob-player", name: "BOB PLAYER", salePrice: 11 }} onClose={() => {}} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Endereço MAC do dispositivo"), { target: { value: "AA:BB:CC:DD:EE:FF" } });
  fireEvent.change(screen.getByLabelText("Nome do cliente"), { target: { value: "Alice" } });
  fireEvent.click(await screen.findByRole("button", { name: /Alice Silva/ }));
  expect(screen.getByLabelText("Nome do cliente")).toHaveValue("Alice Silva");
  expect(screen.getByLabelText("Telefone")).toHaveValue("(21)99999-1234");
  expect(screen.getByLabelText("Endereço MAC do dispositivo")).toHaveValue("AA:BB:CC:DD:EE:FF");
  fireEvent.click(screen.getByRole("button", { name: "Revisar dados" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Compra indisponível" })).toBeDisabled());
});
it("fills the specific IBO Smarters MAC automatically when selecting Gustavo", async () => {
  m.read.mockResolvedValue({ groups: [{ key: "g", name: "Gustavo", whatsapp: "21999991234", apps: [
    { id: "smarters", appId: "ibo-smarters", mac: "AB:CD:EF:12:34:56" },
    { id: "other", appId: "ibo-player", mac: "11:22:33:44:55:66" },
  ] }] });
  render(<QueryClientProvider client={new QueryClient()}><ActivationPurchaseDialog app={{ slug: "ibo-smarters-player", name: "IBO SMARTERS PLAYER", salePrice: 11 }} onClose={() => {}} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Nome do cliente"), { target: { value: "Gus" } });
  fireEvent.click(await screen.findByRole("button", { name: /Gustavo/ }));
  expect(screen.getByLabelText("Endereço MAC do dispositivo")).toHaveValue("AB:CD:EF:12:34:56");
  expect(screen.getByLabelText("Telefone")).toHaveValue("(21)99999-1234");
});
it("requires explicit choice between two matching devices", async () => {
  m.read.mockResolvedValue({ groups: [{ key: "g", name: "Gustavo", apps: [
    { id: "a", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF" },
    { id: "b", appId: "bob-player", mac: "11:22:33:44:55:66" },
  ] }] });
  render(<QueryClientProvider client={new QueryClient()}><ActivationPurchaseDialog app={{ slug: "bob-player", name: "BOB PLAYER", salePrice: 11 }} onClose={() => {}} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Nome do cliente"), { target: { value: "Gus" } });
  fireEvent.click(await screen.findByRole("button", { name: /Gustavo/ }));
  expect(screen.getByLabelText("Endereço MAC do dispositivo")).toHaveValue("");
  fireEvent.click(await screen.findByRole("button", { name: /11:22:33:44:55:66/ }));
  expect(screen.getByLabelText("Endereço MAC do dispositivo")).toHaveValue("11:22:33:44:55:66");
  fireEvent.click(screen.getByRole("button", { name: "Revisar dados" }));
  expect(screen.getByRole("button", { name: "Compra indisponível" })).toBeDisabled();
});
it("sends one reviewed Owner order despite repeated clicks and never sends during preview", async () => {
  m.create.mockReturnValue(new Promise(() => {}));
  render(<QueryClientProvider client={new QueryClient()}><ActivationPurchaseDialog app={{ slug: "bob-player", name: "BOB PLAYER", salePrice: 11 }} activationEnabled onClose={() => {}} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Endereço MAC do dispositivo"), { target: { value: "AA:BB:CC:DD:EE:FF" } });
  fireEvent.click(screen.getByRole("button", { name: "Revisar dados" }));
  const button = screen.getByRole("button", { name: "Confirmar e gerar Pix" });
  fireEvent.click(button); fireEvent.click(button);
  expect(m.create).toHaveBeenCalledTimes(1);
  expect(m.create).toHaveBeenCalledWith({ data: expect.objectContaining({ appSlug: "bob-player", fields: expect.objectContaining({ mac: "AA:BB:CC:DD:EE:FF" }) }) });
});
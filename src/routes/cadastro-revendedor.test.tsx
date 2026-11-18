import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
const token = "a".repeat(64);
const mocks = vi.hoisted(() => ({ signup: vi.fn(), signin: vi.fn(), accept: vi.fn(), read: vi.fn(), profile: vi.fn(), navigate: vi.fn(), getUser: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ ...options as object, useSearch: () => ({ token: "a".repeat(64) }) }), useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/reseller.functions", () => ({ readResellerRegistrationLink: mocks.read, acceptResellerRegistrationLink: mocks.accept, getResellerProfile: mocks.profile }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser, signUp: mocks.signup, signInWithPassword: mocks.signin, signOut: vi.fn() } } }));
import { Route } from "./cadastro-revendedor";
const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
beforeEach(() => { vi.clearAllMocks(); mocks.getUser.mockResolvedValue({ data: { user: null } }); mocks.profile.mockResolvedValue({ reseller: false }); mocks.read.mockResolvedValue({ expiresAt: "2027-01-01" }); });
async function form() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  await screen.findByLabelText("Nome");
  const fields: [string, string][] = [["Nome", "Nova Revenda"], ["Telefone", "8592173306"], ["E-mail", "novo@example.test"], ["Senha", "test-password123"]];
  for (const [label, value] of fields) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const element = screen.getByLabelText("Nome").closest("form");
  if (!element) throw new Error("Missing form");
  return element;
}
it("registers name, ten-digit phone, email and password without admitting unconfirmed users", async () => {
  mocks.signup.mockResolvedValue({ data: { session: null }, error: null });
  fireEvent.submit(await form());
  await screen.findByRole("heading", { name: "Confirme seu e-mail" });
  expect(mocks.signup).toHaveBeenCalledWith({ email: "novo@example.test", password: "test-password123", options: { emailRedirectTo: `${window.location.origin}/cadastro-revendedor?token=${token}`, data: { display_name: "Nova Revenda", phone: "8592173306", reseller_registration_token: token } } });
  expect(mocks.accept).not.toHaveBeenCalled(); expect(mocks.navigate).not.toHaveBeenCalled();
});
it("prevents rapid duplicate signup submissions", async () => {
  let resolve: ((v: unknown) => void) | undefined;
  mocks.signup.mockImplementation(() => new Promise((done) => { resolve = done; }));
  const element = await form(); act(() => { fireEvent.submit(element); fireEvent.submit(element); });
  await waitFor(() => expect(mocks.signup).toHaveBeenCalledTimes(1));
  await act(async () => { resolve?.({ data: { session: null }, error: null }); });
});
it("accepts the verified invitation before entering Revenda", async () => {
  mocks.signup.mockResolvedValue({ data: { session: {} }, error: null }); mocks.accept.mockResolvedValue({ ok: true });
  fireEvent.submit(await form());
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
  expect(mocks.accept).toHaveBeenCalledWith({ data: { token } });
});
it("allows an already signed-in matching account to finish an explicit acceptance", async () => {
  const element = await form();
  fireEvent.click(screen.getByRole("button", { name: "Já tenho conta, entrar" }));
  mocks.getUser.mockResolvedValue({ data: { user: { email: "novo@example.test" } } });
  mocks.accept.mockResolvedValue({ ok: true });
  fireEvent.submit(element);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
  expect(mocks.signin).not.toHaveBeenCalled();
});
it("lets confirmed users sign in after their invitation token has already been consumed", async () => {
  mocks.read.mockResolvedValue(null);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Já confirmei meu cadastro, entrar" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth" }));
  expect(mocks.accept).not.toHaveBeenCalled();
});
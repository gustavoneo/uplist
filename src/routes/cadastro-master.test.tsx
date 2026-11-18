import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
const token = "a".repeat(64);
const mocks = vi.hoisted(() => ({ signup: vi.fn(), signin: vi.fn(), accept: vi.fn(), read: vi.fn(), profile: vi.fn(), navigate: vi.fn(), getUser: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ ...options as object, useSearch: () => ({ token: "a".repeat(64) }) }), useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/reseller.functions", () => ({ readMasterRegistrationInvite: mocks.read, acceptMasterRegistrationInvite: mocks.accept, getResellerProfile: mocks.profile }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser, signUp: mocks.signup, signInWithPassword: mocks.signin, signOut: vi.fn() } } }));
import { Route } from "./cadastro-master";
const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
beforeEach(() => { vi.clearAllMocks(); mocks.getUser.mockResolvedValue({ data: { user: null } }); mocks.profile.mockResolvedValue({ master: null }); mocks.read.mockResolvedValue({ email: "partner@example.test", expiresAt: "2027-01-01" }); });
async function form() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  await screen.findByLabelText("Nome");
  fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Parceiro" } });
  fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "+55 85 9217-3306" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "strong-test-password" } });
  const element = screen.getByLabelText("Nome").closest("form");
  if (!element) throw new Error("Form absent");
  return element;
}
it("binds signup to invite email, saves name/phone and does not admit unconfirmed signup", async () => {
  mocks.signup.mockResolvedValue({ data: { session: null }, error: null });
  const element = await form();
  fireEvent.submit(element);
  await screen.findByRole("heading", { name: "Confirme seu e-mail" });
  expect(mocks.signup).toHaveBeenCalledWith({ email: "partner@example.test", password: "strong-test-password", options: { emailRedirectTo: `${window.location.origin}/cadastro-master?token=${token}`, data: { display_name: "Parceiro", phone: "8592173306", master_invite_token: token } } });
  expect(mocks.accept).not.toHaveBeenCalled();
  expect(mocks.navigate).not.toHaveBeenCalled();
});
it("blocks rapid duplicate Master signups", async () => {
  let resolve: ((value: unknown) => void) | undefined;
  mocks.signup.mockImplementation(() => new Promise((done) => { resolve = done; }));
  const element = await form();
  act(() => { fireEvent.submit(element); fireEvent.submit(element); });
  await waitFor(() => expect(mocks.signup).toHaveBeenCalledTimes(1));
  await act(async () => { resolve?.({ data: { session: null }, error: null }); });
});
it("accepts the invitation before entering Revenda for an existing account", async () => {
  mocks.signin.mockResolvedValue({ error: null }); mocks.accept.mockResolvedValue({ ok: true });
  const element = await form();
  fireEvent.click(screen.getByRole("button", { name: "Já tenho conta, entrar" }));
  fireEvent.submit(element);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
  expect(mocks.accept).toHaveBeenCalledWith({ data: { token } });
  expect(mocks.signup).not.toHaveBeenCalled();
});
it("waits for email-confirmation session hydration without replaying acceptance", async () => {
  mocks.getUser.mockResolvedValueOnce({ data: { user: null } }).mockResolvedValue({ data: { user: { id: "confirmed-partner" } } });
  mocks.profile.mockResolvedValue({ master: { id: "master", status: "active" } });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Page /></QueryClientProvider>);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
  expect(mocks.accept).not.toHaveBeenCalled();
});
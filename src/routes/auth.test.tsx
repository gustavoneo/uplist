import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signup: vi.fn(), signin: vi.fn(), navigate: vi.fn(), google: vi.fn(), profile: vi.fn(), getUser: vi.fn(), claim: vi.fn(), notify: vi.fn(), search: "" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/ntfy.functions", () => ({ notifyNewSignup: mocks.notify }));
vi.mock("@/lib/reseller.functions", () => ({ getResellerProfile: mocks.profile, claimReferral: mocks.claim }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options, useNavigate: () => mocks.navigate, useLocation: () => mocks.search }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp: mocks.signup, signInWithPassword: mocks.signin, getUser: mocks.getUser } } }));
vi.mock("@/integrations/lovable/index", () => ({ lovable: { auth: { signInWithOAuth: mocks.google } } }));
import { Route } from "./auth";
const AuthPage = (Route as unknown as { component: () => React.JSX.Element }).component;

beforeEach(() => { vi.clearAllMocks(); mocks.search = ""; localStorage.clear(); mocks.claim.mockResolvedValue({ linked: true }); mocks.notify.mockResolvedValue({ ok: true }); mocks.getUser.mockResolvedValue({ data: { user: null } }); mocks.profile.mockResolvedValue({ master: null }); });

function signupForm(phone: string) {
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: /Não tem conta/ }));
  fireEvent.change(screen.getByPlaceholderText("E-mail"), { target: { value: "example@example.test" } });
  fireEvent.change(screen.getByPlaceholderText("Senha"), { target: { value: "test-only-password" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Nome completo" }), { target: { value: "Maria Souza" } });
  fireEvent.change(screen.getByRole("textbox", { name: "WhatsApp com DDD" }), { target: { value: phone } });
  const form = screen.getByRole("textbox", { name: "WhatsApp com DDD" }).closest("form");
  if (!form) throw new Error("Missing signup form");
  return form;
}

it("blocks signup below ten phone digits", () => {
  const form = signupForm("629958961");
  expect(screen.getByRole("button", { name: "Criar conta grátis" })).toBeDisabled();
  fireEvent.submit(form);
  expect(mocks.signup).not.toHaveBeenCalled();
});

it.each(["6299589616", "11911113118"])("accepts %s and blocks rapid duplicate signup requests", async (phone) => {
  let finish: ((value: unknown) => void) | undefined;
  mocks.signup.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const form = signupForm(phone);
  expect(screen.getByRole("button", { name: "Criar conta grátis" })).toBeEnabled();
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  expect(mocks.signup).toHaveBeenCalledTimes(1);
  expect(mocks.signup.mock.calls[0]?.[0].options.data.phone).toBe(phone);
  expect(screen.getByRole("button", { name: "Aguarde…" })).toBeDisabled();
  await act(async () => { finish?.({ data: { session: null }, error: null }); });
  expect(screen.getByRole("button", { name: "Criar conta grátis" })).toBeEnabled();
});
it.each(["active", "suspended"])("ordinary sign-in sends a %s Master straight to Revenda", async (status) => {
  mocks.signin.mockResolvedValue({ error: null });
  mocks.profile.mockResolvedValue({ master: { id: "master", status } });
  render(<AuthPage />);
  fireEvent.change(screen.getByPlaceholderText("E-mail"), { target: { value: "master@example.test" } });
  fireEvent.change(screen.getByPlaceholderText("Senha"), { target: { value: "test-only-password" } });
  const form = screen.getByPlaceholderText("Senha").closest("form");
  if (!form) throw new Error("Missing form");
  fireEvent.submit(form);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
});
it("a returning signed-in Master does not enter the direct app flow", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "master" } } });
  mocks.profile.mockResolvedValue({ master: { id: "master", status: "active" } });
  render(<AuthPage />);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
});
it("Google sign-in completion also sends Masters to Revenda", async () => {
  mocks.google.mockResolvedValue({ error: null, redirected: false });
  mocks.profile.mockResolvedValue({ master: { id: "master", status: "active" } });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar com Google" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
});
it.each([{ reseller: true, destination: "/" }, { pendingInvites: 1, destination: "/revenda" }])("ordinary sign-in keeps Master clients in UpLIST and unlinked invitees in consent: %j", async ({ destination, ...profile }) => {
  mocks.signin.mockResolvedValue({ error: null });
  mocks.profile.mockResolvedValue({ master: null, ...profile });
  render(<AuthPage />);
  fireEvent.change(screen.getByPlaceholderText("E-mail"), { target: { value: "reseller@example.test" } });
  fireEvent.change(screen.getByPlaceholderText("Senha"), { target: { value: "test-only-password" } });
  const form = screen.getByPlaceholderText("Senha").closest("form");
  if (!form) throw new Error("Missing form");
  fireEvent.submit(form);
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: destination, replace: true }));
});
it("Google sign-in completion sends Master clients directly to UpLIST", async () => {
  mocks.google.mockResolvedValue({ error: null, redirected: false });
  mocks.profile.mockResolvedValue({ master: null, reseller: true });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar com Google" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
});
it("Google completion claims the saved Master link before reading the account destination", async () => {
  localStorage.setItem("uplist-referral", "master123");
  mocks.google.mockResolvedValue({ error: null, redirected: false });
  mocks.claim.mockImplementation(async () => {
    expect(mocks.profile).not.toHaveBeenCalled();
    return { linked: true };
  });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar com Google" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
  expect(mocks.claim).toHaveBeenCalledWith({ data: { code: "master123" } });
  expect(localStorage.getItem("uplist-referral")).toBeNull();
});
it("failed Google referral claim never falls into the direct signup flow", async () => {
  localStorage.setItem("uplist-referral", "master123");
  mocks.google.mockResolvedValue({ error: null, redirected: false });
  mocks.claim.mockRejectedValue(new Error("Connection unavailable"));
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar com Google" }));
  await waitFor(() => expect(mocks.claim).toHaveBeenCalled());
  expect(mocks.profile).not.toHaveBeenCalled();
  expect(mocks.navigate).not.toHaveBeenCalled();
  expect(localStorage.getItem("uplist-referral")).toBe("master123");
});
it("Google redirects retain the Master code on the public callback URL", async () => {
  mocks.search = "?ref=master123";
  mocks.google.mockResolvedValue({ redirected: true });
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar com Google" }));
  expect(mocks.google).toHaveBeenCalledWith("google", { redirect_uri: `${window.location.origin}/?ref=master123` });
});
it("email signup includes the Master in metadata and the confirmation return URL", async () => {
  localStorage.setItem("uplist-referral", "master123");
  mocks.signup.mockResolvedValue({ data: { session: null }, error: null });
  fireEvent.submit(signupForm("11911113118"));
  await waitFor(() => expect(mocks.signup).toHaveBeenCalled());
  expect(mocks.signup.mock.calls[0]?.[0].options).toMatchObject({
    emailRedirectTo: `${window.location.origin}/?ref=master123`, data: { referral_code: "master123" },
  });
});
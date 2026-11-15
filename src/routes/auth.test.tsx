import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signup: vi.fn(), signin: vi.fn(), navigate: vi.fn(), google: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options, useNavigate: () => mocks.navigate }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp: mocks.signup, signInWithPassword: mocks.signin, getUser: async () => ({ data: { user: null } }) } } }));
vi.mock("@/integrations/lovable/index", () => ({ lovable: { auth: { signInWithOAuth: mocks.google } } }));
import { Route } from "./auth";
const AuthPage = (Route as unknown as { component: () => React.JSX.Element }).component;

beforeEach(() => { vi.clearAllMocks(); });

function signupForm(phone: string) {
  render(<AuthPage />);
  fireEvent.click(screen.getByRole("button", { name: /Não tem conta/ }));
  fireEvent.change(screen.getByPlaceholderText("E-mail"), { target: { value: "example@example.test" } });
  fireEvent.change(screen.getByPlaceholderText("Senha"), { target: { value: "test-only-password" } });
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
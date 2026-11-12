import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PhoneVerificationGate } from "./PhoneVerificationGate";

const mocks = vi.hoisted(() => ({ request: vi.fn(), status: vi.fn(), signOut: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/phone.functions", () => ({ requestPhoneCode: mocks.request, checkPhoneStatus: mocks.status }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: mocks.signOut } } }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.request.mockResolvedValue({ success: true, code: "TEST123", waLink: "https://wa.me/5511999999999?text=TEST123" });
  mocks.status.mockResolvedValue({ verified: false, expired: false });
});

it("blocks incomplete numbers and submits normalized mobile and landline numbers", async () => {
  render(<PhoneVerificationGate onDone={vi.fn()} />);
  const field = screen.getByRole("textbox", { name: "WhatsApp com DDD" });
  const button = screen.getByRole("button", { name: "Gerar código" });
  expect(button).toBeDisabled();
  fireEvent.change(field, { target: { value: "1191113118" } });
  expect(button).toBeDisabled();
  mocks.request.mockResolvedValue({ success: false, message: "Confira o telefone." });
  fireEvent.change(field, { target: { value: "11911113118" } });
  expect(field).toHaveValue("(11) 91111-3118");
  expect(button).toBeEnabled();
  fireEvent.click(button);
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith({ data: { phone: "11911113118" } }));
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.change(field, { target: { value: "1121113118" } });
  fireEvent.click(button);
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith({ data: { phone: "1121113118" } }));
});

it("returns to the same number without signing out and stops waiting for the previous code", async () => {
  const done = vi.fn();
  render(<PhoneVerificationGate onDone={done} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "11911113118" } });
  fireEvent.click(screen.getByRole("button", { name: "Gerar código" }));
  await screen.findByRole("button", { name: "Errei o número, corrigir" });
  vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByRole("button", { name: "Errei o número, corrigir" }));
    expect(screen.getByRole("textbox")).toHaveValue("(11) 91111-3118");
    await act(async () => { vi.advanceTimersByTime(8_000); });
    expect(mocks.status).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});
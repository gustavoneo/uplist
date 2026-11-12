import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ send: vi.fn(), verify: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/phone.functions", () => ({ sendPhoneCode: m.send, verifyPhoneCode: m.verify }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));
import { PhoneVerificationGate } from "./PhoneVerificationGate";
beforeEach(() => { vi.clearAllMocks(); m.send.mockImplementation(async () => ({ success: true, retryAt: new Date(Date.now() + 60000).toISOString() })); m.verify.mockResolvedValue({ success: true }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
async function send() {
  fireEvent.change(screen.getByRole("textbox", { name: "WhatsApp com DDD" }), { target: { value: "11987654321" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar código no WhatsApp" }));
  await screen.findByRole("textbox", { name: "Código de 6 dígitos" });
}
it("unlocks resend after 60 seconds, not 59", async () => {
  vi.useFakeTimers();
  render(<PhoneVerificationGate onDone={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "WhatsApp com DDD" }), { target: { value: "11987654321" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Enviar código no WhatsApp" })); });
  expect(screen.getByRole("button", { name: "Reenviar código" })).toBeDisabled();
  act(() => { vi.advanceTimersByTime(59000); });
  expect(screen.getByRole("button", { name: "Reenviar código" })).toBeDisabled();
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByRole("button", { name: "Reenviar código" })).toBeEnabled();
});
it("calls provisioning only after successful code verification", async () => {
  const onDone = vi.fn();
  m.verify.mockResolvedValueOnce({ success: false, message: "Código incorreto" }).mockResolvedValueOnce({ success: true });
  render(<PhoneVerificationGate onDone={onDone} />); await send();
  fireEvent.change(screen.getByRole("textbox", { name: "Código de 6 dígitos" }), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByRole("alert"); expect(onDone).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
  await screen.findByRole("heading", { name: "WhatsApp confirmado" });
  expect(onDone).toHaveBeenCalledTimes(1);
});
it("a verified profile retries provisioning without asking for another code", async () => {
  const onDone = vi.fn();
  render(<PhoneVerificationGate verified provisionMessage="Tente novamente" onDone={onDone} />);
  fireEvent.click(screen.getByRole("button", { name: "Tentar ativar teste" }));
  await act(async () => {});
  expect(onDone).toHaveBeenCalledTimes(1); expect(m.send).not.toHaveBeenCalled(); expect(m.verify).not.toHaveBeenCalled();
});
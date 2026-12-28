import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LicenseWarning } from "./LicenseWarning";
import { BANNER_DISMISS_KEY, BANNER_DISMISS_ACCOUNT_KEY, type LicenseState } from "@/lib/license";

const license: LicenseState = {
  valid: true, status: "active", expires_at: "2026-11-15T12:00:00Z",
  reminder: "Sua assinatura vence em 3 dias. Pague agora para evitar o bloqueio do sistema.",
  message: "", days_until_due: 3, token: null, offline: false, trial: true,
};
it("shows a persistent non-dismissible notice without checkout while renewals are disabled", () => {
  render(<LicenseWarning license={{ ...license, renewals_enabled: false }} userId="account" />);
  expect(screen.getByRole("status")).toHaveTextContent("Renovações desativadas pelo administrador. Não é possível renovar no momento.");
  expect(screen.queryByRole("link", { name: /Pagar agora/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Fechar aviso" })).not.toBeInTheDocument();
});
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-12T12:00:00"));
  localStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("does not hide a new account's reminder because a previous account dismissed 3 days today", () => {
  localStorage.setItem(BANNER_DISMISS_KEY, "2026-11-12|3");
  localStorage.setItem(BANNER_DISMISS_ACCOUNT_KEY, "previous-account");
  render(<LicenseWarning license={license} userId="new-account" />);
  expect(screen.getByRole("status")).toBeInTheDocument();
});

it("ignores legacy ownerless dismissals", () => {
  localStorage.setItem(BANNER_DISMISS_KEY, "2026-11-12|3");
  render(<LicenseWarning license={license} userId="new-account" />);
  expect(screen.getByRole("status")).toBeInTheDocument();
});

it("saves the required date/day value and only hides for the account that closed it", () => {
  const view = render(<LicenseWarning license={license} userId="account-a" />);
  fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
  expect(localStorage.getItem(BANNER_DISMISS_KEY)).toBe("2026-11-12|3");
  expect(localStorage.getItem(BANNER_DISMISS_ACCOUNT_KEY)).toBe("account-a");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  view.rerender(<LicenseWarning license={license} userId="account-b" />);
  expect(screen.getByRole("status")).toBeInTheDocument();
  view.rerender(<LicenseWarning license={license} userId="account-a" />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("shows again when 3 days becomes 2 on the same day", () => {
  const view = render(<LicenseWarning license={license} userId="account-a" />);
  fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
  view.rerender(<LicenseWarning license={{ ...license, days_until_due: 2 }} userId="account-a" />);
  expect(screen.getByRole("status")).toBeInTheDocument();
});

it("shows again the next day even without changing the day count", () => {
  render(<LicenseWarning license={license} userId="account-a" />);
  fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
  vi.setSystemTime(new Date("2026-11-13T12:00:00"));
  act(() => vi.advanceTimersByTime(60_000));
  expect(screen.getByRole("status")).toBeInTheDocument();
});

it.each([license.reminder ?? "", "AVISO DE TESTE: vence hoje"])("cannot dismiss on day 0 even with a stored dismissal", (reminder) => {
  localStorage.setItem(BANNER_DISMISS_KEY, "2026-11-12|0");
  localStorage.setItem(BANNER_DISMISS_ACCOUNT_KEY, "account-a");
  render(<LicenseWarning license={{ ...license, reminder, days_until_due: 0 }} userId="account-a" />);
  expect(screen.getByRole("status")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Fechar aviso" })).not.toBeInTheDocument();
});

it("never shows a renewal warning for blocked access", () => {
  render(<LicenseWarning license={{ ...license, valid: false }} userId="account-a" />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
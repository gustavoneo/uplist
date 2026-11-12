import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NewAccountNotice } from "./NewAccountNotice";
import { ONBOARDING_KEY, ONBOARDING_VERSION } from "@/lib/onboarding";

const mocks = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => {
    const query = { select: () => query, eq: () => query, maybeSingle: mocks.read, upsert: mocks.save };
    return query;
  },
} }));
const user = { id: "new-account", created_at: "2026-11-12T12:00:00Z" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ data: null, error: null });
  mocks.save.mockResolvedValue({ error: null });
});
afterEach(cleanup);

it("saves acknowledgement for the signed-in account before unlocking, and does not repeat on return", async () => {
  const first = render(<NewAccountNotice user={user}><div>Account content</div></NewAccountNotice>);
  fireEvent.click(await screen.findByRole("button", { name: "Estou ciente e desejo continuar" }));
  await screen.findByText("Account content");
  expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ user_id: "new-account", key: ONBOARDING_KEY, value: { version: ONBOARDING_VERSION, acceptedAt: expect.any(String) } }));
  const saved = mocks.save.mock.calls[0]?.[0].value;
  first.unmount();
  mocks.read.mockResolvedValue({ data: { value: saved }, error: null });
  render(<NewAccountNotice user={user}><div>Account content</div></NewAccountNotice>);
  await screen.findByText("Account content");
  expect(mocks.save).toHaveBeenCalledTimes(1);
});

it("keeps the notice visible if saving fails and allows retry", async () => {
  mocks.save.mockResolvedValueOnce({ error: { message: "offline" } });
  render(<NewAccountNotice user={user}><div>Account content</div></NewAccountNotice>);
  fireEvent.click(await screen.findByRole("button", { name: "Estou ciente e desejo continuar" }));
  await screen.findByRole("alert");
  expect(screen.queryByText("Account content")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Estou ciente e desejo continuar" }));
  await screen.findByText("Account content");
});

it("does not read or write acknowledgement for existing accounts", async () => {
  render(<NewAccountNotice user={{ ...user, created_at: "2026-11-01T00:00:00Z" }}><div>Account content</div></NewAccountNotice>);
  await screen.findByText("Account content");
  expect(mocks.read).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
});

it("does not unlock when the stored acknowledgement cannot be read", async () => {
  mocks.read.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
  render(<NewAccountNotice user={user}><div>Account content</div></NewAccountNotice>);
  fireEvent.click(await screen.findByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(mocks.read).toHaveBeenCalledTimes(2));
  await screen.findByRole("button", { name: "Estou ciente e desejo continuar" });
  expect(screen.queryByText("Account content")).not.toBeInTheDocument();
});
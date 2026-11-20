import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/activation-history.functions", () => ({ readOwnActivationHistory: m.read, removeOwnActivationHistory: vi.fn() }));
import { ActivationHistoryDialog } from "./ActivationHistoryDialog";

it("opens the current account history and displays the returned activation", async () => {
  m.read.mockResolvedValue([{ id: "verified-1", appName: "BOB PLAYER", mac: "AA:BB:CC:DD:EE:FF", activatedAt: "2026-11-20T00:00:00Z", salePrice: 11 }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ActivationHistoryDialog userId="user-a" onClose={() => {}} /></QueryClientProvider>);
  await screen.findByText("AA:BB:CC:DD:EE:FF");
  expect(client.getQueryData(["activation-history", "user-a"])).toEqual([expect.objectContaining({ id: "verified-1" })]);
  expect(client.getQueryData(["activation-history", "user-b"])).toBeUndefined();
});
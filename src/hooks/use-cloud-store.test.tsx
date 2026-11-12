import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { useCloudStore } from "./use-cloud-store";
import { OWN_DNS_KEY, type OwnDns } from "@/lib/own-dns";

const mocks = vi.hoisted(() => ({
  loadDns: vi.fn(), syncDns: vi.fn(), legacyRead: vi.fn(), upsert: vi.fn(), error: vi.fn(),
}));
vi.mock("@/lib/own-dns-relational", () => ({ loadOwnDnsRelational: mocks.loadDns, syncOwnDnsRelational: mocks.syncDns }));
vi.mock("@/lib/relational-sync", () => ({ loadClientsRelational: vi.fn(), syncClientsRelational: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "account-a" } } }) },
  from: () => {
    const query = { select: () => query, eq: () => query, maybeSingle: mocks.legacyRead, upsert: mocks.upsert };
    return query;
  },
} }));

const dns = { id: "orion", name: "Orion", url: "http://recargasprooficial.sbs" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadDns.mockResolvedValue([dns]);
  mocks.syncDns.mockResolvedValue(undefined);
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.legacyRead.mockResolvedValue({ data: { value: [dns] } });
});
afterEach(() => vi.useRealTimers());

it("reads relational DNS and mirrors a successful edit into the legacy backup", async () => {
  const { result } = renderHook(() => useCloudStore<OwnDns[]>(OWN_DNS_KEY, []));
  await waitFor(() => expect(result.current[2]).toBe(true));
  expect(result.current[0]).toEqual([dns]);
  expect(mocks.legacyRead).not.toHaveBeenCalled();
  vi.useFakeTimers();
  act(() => result.current[1]([{ ...dns, name: "Novo nome" }]));
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(mocks.syncDns).toHaveBeenCalledWith("account-a", [{ ...dns, name: "Novo nome" }]);
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "account-a", key: OWN_DNS_KEY, value: [{ ...dns, name: "Novo nome" }] }));
});

it("keeps legacy reads and writes for accounts not switched over", async () => {
  mocks.loadDns.mockResolvedValue(null);
  const { result } = renderHook(() => useCloudStore<OwnDns[]>(OWN_DNS_KEY, []));
  await waitFor(() => expect(result.current[2]).toBe(true));
  expect(result.current[0]).toEqual([dns]);
  vi.useFakeTimers();
  act(() => result.current[1]([]));
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(mocks.syncDns).not.toHaveBeenCalled();
  expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ value: [] }));
});

it("prevents saves after an authoritative DNS load fails", async () => {
  mocks.loadDns.mockRejectedValue(new Error("read failed"));
  const { result } = renderHook(() => useCloudStore<OwnDns[]>(OWN_DNS_KEY, []));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(result.current[2]).toBe(false);
  vi.useFakeTimers();
  act(() => result.current[1]([]));
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(mocks.syncDns).not.toHaveBeenCalled();
  expect(mocks.upsert).not.toHaveBeenCalled();
});

it("defers loading until explicitly requested and does not save partial state", async () => {
  const { result } = renderHook(() => useCloudStore<OwnDns[]>(OWN_DNS_KEY, [], { loadOnMount: false }));
  expect(mocks.loadDns).not.toHaveBeenCalled();
  act(() => result.current[1]([]));
  expect(mocks.upsert).not.toHaveBeenCalled();
  await act(async () => { expect(await result.current[3]()).toEqual([dns]); });
  expect(result.current[2]).toBe(true);
  expect(result.current[0]).toEqual([dns]);
  await result.current[3]();
  expect(mocks.loadDns).toHaveBeenCalledTimes(1);
});
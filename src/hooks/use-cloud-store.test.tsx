import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { useCloudStore } from "./use-cloud-store";
import { OWN_DNS_KEY, type OwnDns } from "@/lib/own-dns";
import { CLIENTS_KEY, type Client } from "@/lib/clients";

const mocks = vi.hoisted(() => ({
  loadDns: vi.fn(), syncDns: vi.fn(), legacyRead: vi.fn(), upsert: vi.fn(), error: vi.fn(), loadClients: vi.fn(), apply: vi.fn(),
}));
vi.mock("@/lib/own-dns-relational", () => ({ loadOwnDnsRelational: mocks.loadDns, syncOwnDnsRelational: mocks.syncDns }));
vi.mock("@/lib/relational-sync", () => ({ loadClientsRelational: mocks.loadClients }));
vi.mock("@/lib/client-changes.functions", () => ({ applyClientChanges: mocks.apply }));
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
  act(() => { void result.current[1]([{ ...dns, name: "Novo nome" }]); });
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
  act(() => { void result.current[1]([]); });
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
  act(() => { void result.current[1]([]); });
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(mocks.syncDns).not.toHaveBeenCalled();
  expect(mocks.upsert).not.toHaveBeenCalled();
});

it("defers loading until explicitly requested and does not save partial state", async () => {
  const { result } = renderHook(() => useCloudStore<OwnDns[]>(OWN_DNS_KEY, [], { loadOnMount: false }));
  expect(mocks.loadDns).not.toHaveBeenCalled();
  act(() => { void result.current[1]([]); });
  expect(mocks.upsert).not.toHaveBeenCalled();
  await act(async () => { expect(await result.current[3]()).toEqual([dns]); });
  expect(result.current[2]).toBe(true);
  expect(result.current[0]).toEqual([dns]);
  await result.current[3]();
  expect(mocks.loadDns).toHaveBeenCalledTimes(1);
});

const tv: Client = { id: "one", name: "Ana", appId: "ibo-player", mac: "AA", key: "", lastAccess: 0, playlists: [] };
it("persists rapid client edits in order as field patches without a browser mirror upload", async () => {
  mocks.loadClients.mockResolvedValue([tv]); mocks.apply.mockResolvedValue(undefined);
  const { result } = renderHook(() => useCloudStore<Client[]>(CLIENTS_KEY, []));
  await waitFor(() => expect(result.current[2]).toBe(true));
  await act(async () => {
    const first = result.current[1]((all) => all.map((c) => ({ ...c, notes: "Sala" })));
    const second = result.current[1]((all) => all.map((c) => ({ ...c, key: "abc" })));
    expect(await first).toBe(true); expect(await second).toBe(true);
  });
  expect(mocks.apply.mock.calls.map(([args]) => args.data.changes[0].changes)).toEqual([{ notes: "Sala" }, { key: "abc" }]);
  expect(mocks.upsert).not.toHaveBeenCalled();
});
it("reports a failed client save and reloads the authoritative state", async () => {
  mocks.loadClients.mockResolvedValue([tv]); mocks.apply.mockRejectedValue(new Error("conflict"));
  const { result } = renderHook(() => useCloudStore<Client[]>(CLIENTS_KEY, []));
  await waitFor(() => expect(result.current[2]).toBe(true));
  await act(async () => { expect(await result.current[1]((all) => all.map((c) => ({ ...c, notes: "Unsaved" })))).toBe(false); });
  expect(mocks.error).toHaveBeenCalledWith("Não foi possível salvar seus clientes", expect.anything());
  expect(result.current[0]).toEqual([tv]);
  expect(mocks.upsert).not.toHaveBeenCalled();
});
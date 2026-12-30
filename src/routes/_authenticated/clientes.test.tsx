import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { Route } from "./clientes";
import type { ComponentType } from "react";

const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/client-directory.functions", () => ({ readClientDirectory: mocks.read }));
vi.mock("@/lib/reseller.functions", () => ({ getResellerProfile: vi.fn(async () => ({ master: null, reseller: false })) }));
vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: (fn: unknown) => fn };
});
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[], vi.fn(), false, vi.fn()] }));
vi.mock("@/hooks/use-trial", () => ({ useIsTrial: () => false, usePlan: () => "premium" }));
vi.mock("@/components/PlanUsage", () => ({ PlanUsage: () => null }));
vi.mock("@/components/PlaylistDialog", () => ({ PlaylistDialog: () => null }));
vi.mock("@/lib/device-session", () => ({ sendPlaylistTo: vi.fn(), readPlaylistsFrom: vi.fn() }));
vi.mock("@/components/TrialLocked", () => ({ TrialLocked: () => null }));
vi.mock("@/components/PanelSessions", () => ({ usePanelSessions: () => ({ sessions: {}, setSessions: vi.fn() }) }));
vi.mock("@tanstack/react-router", async (original) => {
  const actual = await original<typeof import("@tanstack/react-router")>();
  return { ...actual, Link: () => null };
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("retains the focused search field and previous results during a delayed search, then renders the response", async () => {
  const initial = { groups: [{ key: "ana", name: "Ana", apps: [{ id: "tv", name: "Ana", appId: "ibo-player", mac: "AA", key: "", lastAccess: 0, playlists: [] }] }], total: 1, page: 1, pageSize: 25, usage: { people: 1, macs: 1 } };
  let resolveSearch: ((data: typeof initial) => void) | undefined;
  mocks.read.mockImplementation(({ data }) => data.query ? new Promise<typeof initial>((resolve) => { resolveSearch = resolve; }) : Promise.resolve(initial));
  vi.spyOn(Route, "useRouteContext").mockReturnValue({ user: { id: "account-a" } } as ReturnType<typeof Route.useRouteContext>);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["client-directory", "account-a", { query: "", app: "", page: 1, pageSize: 25 }], initial);
  const Page = Route.options.component as ComponentType;
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  const input = screen.getByRole("textbox", { name: "Buscar clientes" });
  input.focus();
  fireEvent.change(input, { target: { value: "Br" } });
  await waitFor(() => expect(resolveSearch).toBeDefined());
  expect(document.activeElement).toBe(input);
  expect(screen.getByText("Ana")).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "Bruno" } });
  await waitFor(() => expect(mocks.read).toHaveBeenCalledWith({ data: expect.objectContaining({ query: "Bruno" }) }));
  expect(document.activeElement).toBe(input);
  await act(async () => { resolveSearch?.({ ...initial, groups: initial.groups.map((group) => ({ ...group, name: "Bruno" })) }); });
  await waitFor(() => expect(screen.getByText("Bruno")).toBeInTheDocument());
  expect(screen.queryByText("Ana")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Buscar clientes" })).toBe(input);
  expect(document.activeElement).toBe(input);
  client.clear();
});
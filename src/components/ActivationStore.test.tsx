import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { activationCatalog, selectAllActivationApps, type ActivationPreference } from "@/lib/activation-store";

const mocks = vi.hoisted(() => ({ selectAll: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/admin.functions", () => ({ saveAreaSetting: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/activation-order.functions", () => ({ hideActivationOrder: vi.fn() }));
vi.mock("@/components/AdministrativeAccess", () => ({ useAdministrativeAccess: () => ({ settings: [], master: true, permissions: [] }) }));
vi.mock("@/lib/activation-store.functions", () => ({ selectAllActivationPreferences: mocks.selectAll, saveActivationPreference: mocks.save }));
vi.mock("@/lib/client-directory.functions", () => ({ readClientDirectory: vi.fn() }));
vi.mock("@/lib/gerencia-clientes.functions", () => ({ createGerenciaActivation: vi.fn(), readGerenciaOrders: vi.fn(), refreshGerenciaActivation: vi.fn() }));
vi.mock("@/lib/activation-sale.functions", () => ({ createActivationSalePix: vi.fn(), checkActivationSalePix: vi.fn(), readActivationSales: vi.fn() }));
import { ActivationStore, ActivationStorefront } from "./ActivationStore";

beforeEach(() => vi.clearAllMocks());

it("filters the storefront and restores the apps when the search is cleared", () => {
  render(<ActivationStorefront apps={[
    { slug: "bob-player", name: "BOB PLAYER", salePrice: 11 },
    { slug: "ibo-player", name: "IBO PLAYER", salePrice: 12 },
  ]} />);
  const search = screen.getByRole("textbox", { name: "Buscar aplicativo na loja" });
  fireEvent.change(search, { target: { value: "bob" } });
  expect(screen.getByRole("heading", { name: "BOB PLAYER" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "IBO PLAYER" })).not.toBeInTheDocument();
  fireEvent.change(search, { target: { value: "missing" } });
  expect(screen.queryByRole("heading", { name: "BOB PLAYER" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
  expect(screen.getByRole("heading", { name: "IBO PLAYER" })).toBeInTheDocument();
});

it("shows the available app count at the start of the storefront and narrows it while searching", () => {
  render(<ActivationStorefront apps={[
    { slug: "bob-player", name: "BOB PLAYER", salePrice: 11 },
    { slug: "ibo-player", name: "IBO PLAYER", salePrice: 12 },
    { slug: "vu-player", name: "VU PLAYER", salePrice: 13 },
  ]} />);
  expect(screen.getByText("3 aplicativos disponíveis")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar aplicativo na loja" }), { target: { value: "player" } });
  expect(screen.getByText("3 de 3 aplicativos")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar aplicativo na loja" }), { target: { value: "bob" } });
  expect(screen.getByText("1 de 3 aplicativos")).toBeInTheDocument();
});

it("selects the whole catalog even during a filtered search and retains custom prices in preview", async () => {
  const initial: ActivationPreference[] = [{ slug: "bob-player", enabled: false, salePrice: 27, costPrice: 8 }];
  mocks.selectAll.mockResolvedValue(selectAllActivationApps(initial));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function View() {
    const { data } = useQuery({ queryKey: ["activation-catalog", "owner-test"], queryFn: async () => initial, initialData: initial, staleTime: Infinity });
    return <ActivationStore preferences={data} />;
  }
  render(<QueryClientProvider client={queryClient}><View /></QueryClientProvider>);
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar aplicativos" }), { target: { value: " nuvtv " } });
  expect(within(screen.getByRole("tabpanel")).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["NUVTV"]);
  fireEvent.click(screen.getByRole("button", { name: "Marcar todos os apps" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Todos selecionados" })).toBeDisabled());
  const stored = queryClient.getQueryData<ActivationPreference[]>(["activation-catalog", "owner-test"]) ?? [];
  expect(activationCatalog(stored).filter((app) => app.enabled)).toHaveLength(200);
  expect(stored.find((app) => app.slug === "bob-player")).toMatchObject({ salePrice: 27, costPrice: 8 });
  expect(mocks.selectAll).toHaveBeenCalledTimes(1);
  expect(mocks.save).not.toHaveBeenCalled();
});
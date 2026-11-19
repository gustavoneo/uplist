import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), history: [] as unknown[] }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [mocks.history, mocks.save] }));
vi.mock("@/lib/iptv.functions", () => ({ testM3u: vi.fn() }));
vi.mock("@/lib/xtream-test", () => ({ testM3uInBrowser: vi.fn() }));
import { testM3u } from "@/lib/iptv.functions";
import { testM3uInBrowser } from "@/lib/xtream-test";
import { Route } from "./m3u";
const M3uPage = (Route as unknown as { component: () => React.JSX.Element }).component;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.history = [{ id: "test-1", host: "https://example.test", username: "test", password: "test", live: 1, vod: 2, series: 3, at: Date.now() }];
});

it("cancel preserves history and explicit confirmation clears only history", () => {
  render(<M3uPage />);
  fireEvent.click(screen.getByRole("button", { name: "Limpar histórico" }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Limpar histórico" }));
  fireEvent.click(screen.getByRole("alertdialog").querySelector("button:last-child") as HTMLButtonElement);
  expect(mocks.save).toHaveBeenCalledTimes(1);
  expect(mocks.save).toHaveBeenCalledWith([]);
});

const success = { ok: true as const, partial: false, account: { status: 'Active', expDate: null, activeCons: 0, maxConnections: 1, isTrial: false, formats: [] }, server: { host: 'example.test', port: '443', httpsPort: null, protocol: 'https', timezone: 'UTC' }, live: { items: [], categories: [], total: 10 }, vod: { items: [], categories: [], total: 20 }, series: { items: [], categories: [], total: 30 } };

it('falls back after an admitted gateway failure and saves the successful result', async () => {
  vi.mocked(testM3u).mockResolvedValue({ ok: false, error: 'HTTP 502', browserFallback: true });
  vi.mocked(testM3uInBrowser).mockResolvedValue(success);
  render(<M3uPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Re-testar' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  expect(testM3uInBrowser).toHaveBeenCalledWith({ host: 'https://example.test', username: 'test', password: 'test' });
  const next = mocks.save.mock.calls[0]?.[0](mocks.history);
  expect(next[0]).toMatchObject({ live: 10, vod: 20, series: 30 });
});

it('does not call browser fallback if authenticated admission fails', async () => {
  vi.mocked(testM3u).mockRejectedValue(new Error('Feature denied'));
  render(<M3uPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Re-testar' }));
  await waitFor(() => expect(testM3u).toHaveBeenCalledTimes(1));
  expect(testM3uInBrowser).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
});

it('does not call browser fallback for invalid credentials', async () => {
  vi.mocked(testM3u).mockResolvedValue({ ok: false, error: 'Usuário ou senha inválidos.', browserFallback: false });
  render(<M3uPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Re-testar' }));
  await waitFor(() => expect(testM3u).toHaveBeenCalledTimes(1));
  expect(testM3uInBrowser).not.toHaveBeenCalled();
  expect(mocks.save).not.toHaveBeenCalled();
});
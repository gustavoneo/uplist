import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), history: [] as unknown[] }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [mocks.history, mocks.save] }));
vi.mock("@/lib/iptv.functions", () => ({ testM3u: vi.fn() }));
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
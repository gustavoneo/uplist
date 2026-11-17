import { StrictMode } from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLoginBackup } from "./use-login-backup";

const { sync } = vi.hoisted(() => ({ sync: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => sync }));
vi.mock("@/lib/backup.functions", () => ({ syncBackupNow: {} }));

function Entry({ owner = "owner-a", enabled = true }: { owner?: string; enabled?: boolean }) {
  useLoginBackup(owner, enabled);
  return null;
}

beforeEach(() => { sync.mockReset(); sync.mockResolvedValue({ ok: true }); });
afterEach(cleanup);

it("uploads once on app entry, even with effect replay and navigation updates", () => {
  const view = render(<StrictMode><Entry /></StrictMode>);
  view.rerender(<StrictMode><Entry /></StrictMode>);
  expect(sync).toHaveBeenCalledTimes(1);
});

it("waits for admitted access and backup permission without replaying on refresh", () => {
  const view = render(<Entry enabled={false} />);
  expect(sync).not.toHaveBeenCalled();
  view.rerender(<Entry enabled />);
  expect(sync).toHaveBeenCalledTimes(1);
  view.rerender(<Entry enabled={false} />);
  view.rerender(<Entry enabled />);
  expect(sync).toHaveBeenCalledTimes(1);
});

it("backs up the next account and a new app entry independently", () => {
  const view = render(<Entry />);
  view.rerender(<Entry owner="owner-b" />);
  expect(sync).toHaveBeenCalledTimes(2);
  view.unmount();
  render(<Entry owner="owner-b" />);
  expect(sync).toHaveBeenCalledTimes(3);
});

it("handles an upload failure without retrying or blocking entry", async () => {
  sync.mockRejectedValue(new Error("Cloud unavailable"));
  const view = render(<Entry />);
  await waitFor(() => expect(sync).toHaveBeenCalledTimes(1));
  view.rerender(<Entry />);
  expect(sync).toHaveBeenCalledTimes(1);
});
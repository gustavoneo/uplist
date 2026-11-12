import { afterEach, describe, expect, it, vi } from "vitest";
import { createPortalQueue, PORTAL_QUEUE_LIMITS } from "./portal-queue";

afterEach(() => vi.useRealTimers());
describe("portal request queue", () => {
  it("allows only three simultaneous calls across hosts", async () => {
    const queue = createPortalQueue();
    const releases: (() => void)[] = [];
    let active = 0;
    let peak = 0;
    const jobs = Array.from({ length: 6 }, (_, i) => queue.run(String(i), async () => {
      active++; peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
    }));
    await vi.waitFor(() => expect(releases).toHaveLength(3));
    expect(active).toBe(3);
    releases.slice(0, 3).forEach((release) => release());
    await vi.waitFor(() => expect(releases).toHaveLength(6));
    releases.slice(3).forEach((release) => release());
    await Promise.all(jobs);
    expect(peak).toBe(3);
  });
  it("serializes a host with 350ms between starts and preserves FIFO", async () => {
    vi.useFakeTimers();
    const queue = createPortalQueue();
    const starts: number[] = [];
    const order: number[] = [];
    const jobs = [1, 2, 3].map((id) => queue.run("same", async () => { starts.push(Date.now()); order.push(id); }));
    await vi.advanceTimersByTimeAsync(0);
    expect(order).toEqual([1]);
    await vi.advanceTimersByTimeAsync(349);
    expect(order).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1);
    expect(order).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(350);
    await Promise.all(jobs);
    expect(order).toEqual([1, 2, 3]);
    const [first, second, third] = starts;
    if (first === undefined || second === undefined || third === undefined) throw new Error("Missing request start");
    expect(second - first).toBe(350);
    expect(third - second).toBe(350);
  });
  it("does not overlap a slow host but lets other hosts progress", async () => {
    const queue = createPortalQueue({ ...PORTAL_QUEUE_LIMITS, spacingMs: 0 });
    let release: (() => void) | undefined;
    const first = queue.run("slow", () => new Promise<void>((resolve) => { release = resolve; }));
    const same = vi.fn(async () => "same");
    const second = queue.run("slow", same);
    expect(await queue.run("other", async () => "other")).toBe("other");
    expect(same).not.toHaveBeenCalled();
    release?.();
    await first;
    expect(await second).toBe("same");
  });
  it("releases a failed slot without retrying the write", async () => {
    const queue = createPortalQueue({ ...PORTAL_QUEUE_LIMITS, spacingMs: 0 });
    const write = vi.fn(() => { throw new Error("timeout"); });
    const failed = queue.run("host", write);
    const next = queue.run("host", async () => "next");
    await expect(failed).rejects.toThrow("timeout");
    expect(await next).toBe("next");
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("bounds waiting requests at 100", async () => {
    const queue = createPortalQueue({ ...PORTAL_QUEUE_LIMITS, spacingMs: 0 });
    let release: (() => void) | undefined;
    const running = queue.run("host", () => new Promise<void>((resolve) => { release = resolve; }));
    const waiting = Array.from({ length: 100 }, () => queue.run("host", async () => "ok"));
    await expect(queue.run("host", async () => "overflow")).rejects.toThrow("muitos envios");
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    release?.();
    await running;
    expect(await Promise.all(waiting)).toHaveLength(100);
  });
});
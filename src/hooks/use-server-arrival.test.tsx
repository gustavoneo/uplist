import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useServerArrival } from "./use-server-arrival";

function Grid({ revision, ready, count = 31 }: { revision: number; ready: boolean; count?: number }) {
  const ref = useServerArrival(revision, ready);
  return <div ref={ref}>{Array.from({ length: count }, (_, index) => <button key={index} className="trial-server-chip">{index}</button>)}</div>;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(reducedMotion = false) {
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }));
  vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion }));
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  return { animate, cancel };
}

describe("server list arrival", () => {
  it("stages a successfully read list in order without replaying ordinary updates", () => {
    const { animate, cancel } = setup();
    const grid = render(<Grid revision={0} ready={false} />);
    expect(animate).not.toHaveBeenCalled();
    grid.rerender(<Grid revision={1} ready />);
    expect(animate).toHaveBeenCalledTimes(31);
    const delays = animate.mock.calls.map((call) => (call as unknown as [Keyframe[], KeyframeAnimationOptions])[1].delay ?? 0);
    expect(delays[0]).toBe(650);
    expect(delays[30]).toBe(4850);
    expect(delays.every((delay, index) => index === 0 || delay > (delays[index - 1] ?? 0))).toBe(true);
    grid.rerender(<Grid revision={1} ready count={3} />);
    expect(animate).toHaveBeenCalledTimes(31);
    grid.rerender(<Grid revision={2} ready count={3} />);
    expect(cancel).toHaveBeenCalledTimes(31);
    expect(animate).toHaveBeenCalledTimes(34);
  });

  it("still animates when the system reduce-animations setting is on", () => {
    const { animate } = setup(true);
    render(<Grid revision={1} ready count={5} />);
    expect(animate).toHaveBeenCalledTimes(5);
  });
});
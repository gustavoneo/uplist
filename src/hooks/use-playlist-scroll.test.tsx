import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePlaylistScroll } from "./use-playlist-scroll";

function Panel({ connection }: { connection: number }) {
  const ref = usePlaylistScroll(connection);
  return <div ref={ref} />;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(reducedMotion = false) {
  const scroll = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: scroll });
  vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion }));
  let frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.push(fn); return frames.length; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const flush = () => act(() => {
    while (frames.length) { const next = frames; frames = []; next.forEach((fn) => fn(0)); }
  });
  return { scroll, flush };
}

describe("playlist navigation after connection", () => {
  it("scrolls on mount and reconnect, not ordinary playlist updates", () => {
    const { scroll, flush } = setup();
    const panel = render(<Panel connection={1} />);
    flush();
    expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    panel.rerender(<Panel connection={1} />);
    flush();
    expect(scroll).toHaveBeenCalledTimes(1);
    panel.rerender(<Panel connection={2} />);
    flush();
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("respects reduced motion", () => {
    const { scroll, flush } = setup(true);
    render(<Panel connection={1} />);
    flush();
    expect(scroll).toHaveBeenCalledWith({ behavior: "instant", block: "start" });
  });
});
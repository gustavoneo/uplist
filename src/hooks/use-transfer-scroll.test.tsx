import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTransferScroll } from "./use-transfer-scroll";

function setup(reduced = false) {
  const scroll = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: scroll });
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  let frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frames.push(fn); return frames.length; });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const flush = () => act(() => { while (frames.length) { const next = frames; frames = []; next.forEach(fn => fn(0)); } });
  return { scroll, flush };
}
let advance: (target: string) => void;
function Flow() { const flow = useTransferScroll(); advance = flow.advance; return <div ref={flow.ref}><div data-transfer-target="review" /></div>; }
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("does not scroll on entry; each explicit advance scrolls to the next action", () => {
  const { scroll, flush } = setup(); render(<Flow />); flush(); expect(scroll).not.toHaveBeenCalled();
  act(() => advance("review")); flush(); expect(scroll).toHaveBeenCalledWith({ behavior: "smooth", block: "start", inline: "nearest" });
  act(() => advance("review")); flush(); expect(scroll).toHaveBeenCalledTimes(2);
});
it("uses instant scrolling when reduced motion is requested", () => {
  const { scroll, flush } = setup(true); render(<Flow />); act(() => advance("review")); flush();
  expect(scroll).toHaveBeenCalledWith({ behavior: "instant", block: "start", inline: "nearest" });
});
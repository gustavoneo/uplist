import { useEffect, useRef } from "react";

/** Run only after a successful connection, never after playlist edits or refreshes. */
export function usePlaylistScroll(connection: number) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      // Wait for the connected panel to mount and the mobile keyboard to close.
      const active = document.activeElement;
      if (active instanceof HTMLInputElement) active.blur();
      frame = requestAnimationFrame(() => {
        ref.current?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          block: "start",
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [connection]);

  return ref;
}
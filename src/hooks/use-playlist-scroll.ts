import { useEffect, useRef } from "react";

/** Run only after a successful connection, never after playlist edits or refreshes; the target is the app card so app/MAC details stay visible above the list. */
export function usePlaylistScroll(connection: number, enabled = true) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    const scroll = () => ref.current?.scrollIntoView({ behavior, block: "start" });
    let frame = requestAnimationFrame(() => {
      // Wait for the connected panel to mount and the mobile keyboard to close.
      const active = document.activeElement;
      if (active instanceof HTMLInputElement) active.blur();
      frame = requestAnimationFrame(scroll);
    });
    // Re-align once the keyboard finished closing and async playlists rendered,
    // otherwise the sticky header covers the top of the list area on phones.
    const retry = window.setTimeout(() => {
      scroll();
      // Restart the arrival effect once the panel is in view so it is seen on every screen size.
      ref.current?.getAnimations?.({ subtree: true }).forEach((a) => { a.currentTime = 0; a.play(); });
    }, 600);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(retry); };
  }, [connection, enabled]);

  return ref;
}
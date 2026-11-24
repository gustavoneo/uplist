import { useEffect, useRef } from "react";

/** Animate only a newly read server list, never ordinary filters or selection.
 *  Runs even with the system "reduce animations" setting, like the playlist arrival, because the effect is short and requested. */
export function useServerArrival(revision: number, ready: boolean, selector = ".trial-server-chip") {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLElement>(selector) ?? []);
    const step = Math.min(140, 4200 / Math.max(buttons.length - 1, 1));
    const animations = buttons.flatMap((button, index) => {
      if (typeof button.animate !== "function") return [];
      const animation = button.animate([
        { opacity: 0, transform: "translateY(-48px) scale(0.9)", offset: 0 },
        { opacity: 1, transform: "translateY(6px) scale(1.02)", offset: 0.65 },
        { opacity: 1, transform: "translateY(-2px)", offset: 0.85 },
        { opacity: 1, transform: "none", offset: 1 },
      ], {
        duration: 900,
        delay: 650 + index * step,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
      return [animation];
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [revision, ready, selector]);

  return ref;
}

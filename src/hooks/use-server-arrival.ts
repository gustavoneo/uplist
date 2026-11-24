import { useEffect, useRef } from "react";

/** Animate only a newly read server list, never ordinary filters or selection.
 *  Runs even with the system "reduce animations" setting, like the playlist arrival, because the effect is short and requested. */
export function useServerArrival(revision: number, ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>(".trial-server-chip") ?? []);
    const step = Math.min(55, 1600 / Math.max(buttons.length - 1, 1));
    const animations = buttons.flatMap((button, index) => {
      if (typeof button.animate !== "function") return [];
      const rotation = index % 2 === 0 ? -8 : 8;
      const animation = button.animate([
        { opacity: 0, transform: `translateY(-70px) rotate(${rotation}deg) scale(0.8)`, offset: 0 },
        { opacity: 1, transform: `translateY(8px) rotate(${-rotation / 4}deg) scale(1.04)`, offset: 0.6 },
        { opacity: 1, transform: "translateY(-3px) rotate(0deg) scale(0.99)", offset: 0.82 },
        { opacity: 1, transform: "none", offset: 1 },
      ], {
        duration: 560,
        delay: 650 + index * step,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
      return [animation];
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [revision, ready]);

  return ref;
}

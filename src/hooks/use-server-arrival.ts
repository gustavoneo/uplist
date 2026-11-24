import { useEffect, useRef } from "react";

/** Animate only a newly read server list, never ordinary filters or selection. */
export function useServerArrival(revision: number, ready: boolean) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ready || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>(".trial-server-chip") ?? []);
    const animations = buttons.flatMap((button, index) => {
      if (typeof button.animate !== "function") return [];
      const rotation = index % 2 === 0 ? -3 : 3;
      const animation = button.animate([
        { opacity: 0, transform: `translateY(-24px) rotate(${rotation}deg) scale(0.92)`, offset: 0 },
        { opacity: 1, transform: "translateY(3px) rotate(0deg) scale(1.02)", offset: 0.7 },
        { opacity: 1, transform: "none", offset: 1 },
      ], {
        duration: 460,
        delay: 650 + index * Math.min(55, 1600 / Math.max(buttons.length - 1, 1)),
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      });
      return [animation];
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [revision, ready]);

  return ref;
}
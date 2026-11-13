import { useEffect, useRef, useState } from "react";

/** Only explicit workflow advances scroll; initial reads and text edits never do. */
export function useTransferScroll() {
  const ref = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState<{ target: string; revision: number } | null>(null);
  const advance = (target: string) => setRequest((previous) => ({ target, revision: (previous?.revision ?? 0) + 1 }));
  useEffect(() => {
    if (!request) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const target = ref.current?.querySelector<HTMLElement>(`[data-transfer-target="${request.target}"]`);
        if (!target) return;
        const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
        target.scrollIntoView?.({ behavior, block: "start", inline: "nearest" });
        if (behavior === "smooth") target.animate?.([{ opacity: 0.65 }, { opacity: 1 }], { duration: 500 });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [request]);
  return { ref, advance };
}
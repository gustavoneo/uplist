import { useEffect, useRef } from "react";
import { AlertTriangle, Hourglass, Bell, Siren, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { licenseWarning, payUrl, type LicenseState } from "@/lib/license";

const ICONS = { early: AlertTriangle, soon: Hourglass, tomorrow: Bell, due: Siren };

export function LicenseWarning({ license }: { license: LicenseState }) {
  const warning = licenseWarning(license);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    const parent = bar?.parentElement;
    if (!bar || !parent) return;
    const update = () => parent.style.setProperty("--license-banner-height", `${bar.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => { observer.disconnect(); parent.style.removeProperty("--license-banner-height"); };
  }, [warning?.message, warning?.tone]);
  if (!warning) return null;
  const Icon = ICONS[warning.tone];
  return (
    <div ref={ref} role="status" aria-live="polite" data-tone={warning.tone} className="license-warning sticky top-0 z-40 flex flex-wrap items-center gap-3 border-b-2 px-4 py-3 text-sm font-bold sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
        <p className="min-w-0 break-words">{warning.test && <strong className="mr-2">[TESTE]</strong>}{warning.message}</p>
      </div>
      <Button asChild variant="license" className="ml-auto shrink-0">
        <a href={license.renew_url || payUrl(license.token)} target="_blank" rel="noopener noreferrer">Pagar agora<ExternalLink aria-hidden="true" /></a>
      </Button>
    </div>
  );
}
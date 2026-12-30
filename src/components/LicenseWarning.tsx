import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Hourglass, Bell, Siren, Zap, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BANNER_DISMISS_KEY,
  BANNER_DISMISS_ACCOUNT_KEY,
  LICENSE_POLL_MS,
  RENEWALS_NOTICE,
  bannerDismissValue,
  daysLeft,
  isBannerDismissed,
  licenseWarning,
  type LicenseState,
} from "@/lib/license";
import { publicSubscriptionPath } from "@/lib/public-billing";

const ICONS = { early: AlertTriangle, soon: Hourglass, tomorrow: Bell, due: Siren };

export function LicenseWarning({
  license,
  userId,
  onPayClick,
}: {
  license: LicenseState;
  userId: string;
  onPayClick?: () => void;
}) {
  const blocked = license.renewals_enabled === false;
  const warning = blocked ? { message: RENEWALS_NOTICE, test: false, tone: "due" as const } : licenseWarning(license);
  const publicPath = publicSubscriptionPath(license.public_token);
  const ref = useRef<HTMLDivElement>(null);
  const days = license.days_until_due ?? daysLeft(license.expires_at);
  const closable = !blocked && !!warning && warning.tone !== "due" && days !== 0;
  const [dismissal, setDismissal] = useState<{ userId: string; value: string } | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const dismissed =
    closable && (checkedFor !== userId || (dismissal?.userId === userId && isBannerDismissed(dismissal.value, days)));

  useEffect(() => {
    const refresh = () => {
      try {
        const value = localStorage.getItem(BANNER_DISMISS_KEY);
        const owner = localStorage.getItem(BANNER_DISMISS_ACCOUNT_KEY);
        setDismissal(owner === userId && value && isBannerDismissed(value, days) ? { userId, value } : null);
      } catch {
        setDismissal(null);
      }
      setCheckedFor(userId);
    };
    refresh();
    const timer = setInterval(refresh, LICENSE_POLL_MS);
    window.addEventListener("storage", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", refresh);
    };
  }, [userId, days, warning?.message]);

  const dismiss = () => {
    if (!closable) return;
    const value = bannerDismissValue(days);
    setDismissal({ userId, value });
    try {
      localStorage.setItem(BANNER_DISMISS_ACCOUNT_KEY, userId);
      localStorage.setItem(BANNER_DISMISS_KEY, value);
    } catch {
      /* storage unavailable */
    }
  };

  useEffect(() => {
    const bar = ref.current;
    const parent = bar?.parentElement;
    if (!bar || !parent) return;
    const update = () => parent.style.setProperty("--license-banner-height", `${bar.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      parent.style.removeProperty("--license-banner-height");
    };
  }, [warning?.message, warning?.tone, dismissed]);

  if (!warning || dismissed) return null;
  const Icon = ICONS[warning.tone];

  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      data-tone={warning.tone}
      className="license-warning sticky top-0 z-40 flex flex-wrap items-center gap-3 border-b-2 px-4 py-3 text-sm font-bold sm:px-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
        <p className="min-w-0 break-words">
          {warning.test && <strong className="mr-2">[TESTE]</strong>}
          {warning.message}
        </p>
      </div>
      {!blocked && publicPath ? (
        <Button asChild variant="license" className="ml-auto shrink-0">
          <a href={publicPath}>
            <Zap aria-hidden="true" className="h-4 w-4" />
            Renovar agora
          </a>
        </Button>
      ) : !blocked && onPayClick ? (
        <Button type="button" variant="license" className="ml-auto shrink-0" onClick={onPayClick}>
          <Zap aria-hidden="true" className="h-4 w-4" />
          Renovar agora
        </Button>
      ) : null}
      {closable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Fechar aviso"
          onClick={dismiss}
          className="h-6 w-6 shrink-0 text-inherit hover:bg-foreground/10 hover:text-inherit"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
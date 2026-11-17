import { useState } from "react";
import type { CatalogApp } from "@/lib/app-catalog";

/** App logo; falls back to initials when the app has no logo URL or it fails to load. */
export function AppLogo({ app, size = 36 }: { app: CatalogApp; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (!app.logo || broken) {
    const initials = app.name.replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    return (
      <div className="grid shrink-0 place-items-center rounded-lg bg-primary font-black text-primary-foreground"
        style={{ width: size, height: size, fontSize: Math.max(10, size / 3) }}>
        {initials}
      </div>
    );
  }
  return (
    <img src={app.logo} alt={app.name} data-app-logo={app.id} loading="lazy" width={size} height={size} onError={() => setBroken(true)}
      className="app-logo shrink-0 rounded-lg bg-card object-contain ring-1 ring-border" style={{ width: size, height: size }} />
  );
}

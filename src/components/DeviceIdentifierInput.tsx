import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatMac } from "@/lib/iptv";
import { isWindowsUuid } from "@/lib/device-identifier";

export function DeviceIdentifierInput({ appId, value, onChange, className }: {
  appId: string; value: string; onChange: (value: string) => void; className?: string;
}) {
  const [windows, setWindows] = useState(isWindowsUuid(value));
  useEffect(() => { setWindows(appId === "cap-player" && isWindowsUuid(value)); }, [appId]);
  useEffect(() => { if (isWindowsUuid(value)) setWindows(true); }, [value]);
  const uuidMode = appId === "cap-player" && windows;
  return <div className="space-y-2">
    {appId === "cap-player" && <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={windows} onCheckedChange={(checked) => { setWindows(checked === true); onChange(""); }} />
      Usuário Windows (UUID)
    </label>}
    <Input aria-label={uuidMode ? "UUID do Windows" : "MAC do aparelho"} className={className ?? "font-mono"}
      placeholder={uuidMode ? "XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" : "MAC (XX:XX:XX:XX:XX:XX)"}
      maxLength={uuidMode ? 36 : 17} value={value}
      onChange={(event) => onChange(uuidMode ? event.target.value.trim().toUpperCase() : formatMac(event.target.value))} />
  </div>;
}
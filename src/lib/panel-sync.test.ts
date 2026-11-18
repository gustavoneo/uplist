import { expect, it } from "vitest";
import { PANEL_SYNC_INTERVAL_MS, syncRemainingSeconds, syncCountdown } from "./panel-sync";
it("blocks for exactly 30 minutes and releases at the boundary", () => {
  const start = Date.parse("2026-11-18T20:00:00Z");
  const end = new Date(start + PANEL_SYNC_INTERVAL_MS).toISOString();
  expect(PANEL_SYNC_INTERVAL_MS).toBe(1800000);
  expect(syncRemainingSeconds(end, start)).toBe(1800);
  expect(syncRemainingSeconds(end, start + 1799999)).toBe(1);
  expect(syncRemainingSeconds(end, start + 1800000)).toBe(0);
  expect(syncCountdown(1800)).toBe("30:00");
  expect(syncCountdown(1662)).toBe("27:42");
});
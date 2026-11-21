import { describe, expect, it } from "vitest";
import { isNewAccount, isNtfyTopic } from "./ntfy";

describe("ntfy new-client notice", () => {
  const now = Date.parse("2026-11-21T23:00:00Z");
  it("notifies accounts created within the last 24h", () => expect(isNewAccount("2026-11-21T10:00:00Z", now)).toBe(true));
  it("skips older accounts", () => expect(isNewAccount("2026-11-20T22:00:00Z", now)).toBe(false));
  it("rejects topics that could change the URL path", () => { expect(isNtfyTopic("uplist-avisos")).toBe(true); expect(isNtfyTopic("a/../x")).toBe(false); });
});

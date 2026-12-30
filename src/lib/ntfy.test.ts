import { describe, expect, it } from "vitest";
import {
  DEFAULT_NTFY_SERVER,
  DEFAULT_NTFY_TOPIC,
  isNewAccount,
  isNtfyTopic,
  mergeNtfySettings,
  normalizeNtfyServerUrl,
  ntfySettingsInputSchema,
} from "./ntfy";

describe("ntfy helpers and configuration", () => {
  const now = Date.parse("2026-11-21T23:00:00Z");

  it("notifies accounts created within the last 24h", () => {
    expect(isNewAccount("2026-11-21T10:00:00Z", now)).toBe(true);
  });

  it("skips older accounts", () => {
    expect(isNewAccount("2026-11-20T22:00:00Z", now)).toBe(false);
  });

  it("validates topics and rejects path traversal characters", () => {
    expect(isNtfyTopic("uplist-vendas-apps")).toBe(true);
    expect(isNtfyTopic("uplist-avisos")).toBe(true);
    expect(isNtfyTopic("a/../x")).toBe(false);
    expect(isNtfyTopic("ab")).toBe(false);
  });

  it("normalizes HTTPS server URLs and rejects insecure or malformed URLs", () => {
    expect(normalizeNtfyServerUrl("https://ntfy.sh///")).toBe("https://ntfy.sh");
    expect(normalizeNtfyServerUrl("https://ntfy.example.com/push/")).toBe("https://ntfy.example.com/push");
    expect(normalizeNtfyServerUrl("http://ntfy.sh")).toBeNull();
    expect(normalizeNtfyServerUrl("https://user:pass@ntfy.sh")).toBeNull();
    expect(normalizeNtfyServerUrl("https://ntfy.sh?foo=bar")).toBeNull();
  });

  it("defaults merged settings to https://ntfy.sh and uplist-vendas-apps", () => {
    const merged = mergeNtfySettings(null);
    expect(merged.enabled).toBe(true);
    expect(merged.serverUrl).toBe(DEFAULT_NTFY_SERVER);
    expect(merged.topic).toBe(DEFAULT_NTFY_TOPIC);
    expect(merged.events).toEqual({
      paymentApproved: true,
      appActivation: true,
      newSignup: true,
      manualRenewal: true,
      paymentError: true,
    });
  });

  it("validates ntfySettingsInputSchema and strips trailing slashes", () => {
    const parsed = ntfySettingsInputSchema.parse({
      enabled: true,
      serverUrl: "https://ntfy.sh/",
      topic: "uplist-vendas-apps",
      events: {
        paymentApproved: true,
        appActivation: true,
        newSignup: false,
        manualRenewal: true,
        paymentError: true,
      },
    });
    expect(parsed.serverUrl).toBe("https://ntfy.sh");
    expect(parsed.events.newSignup).toBe(false);
    expect(parsed.events.appActivation).toBe(true);
  });
});

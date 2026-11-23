import { describe, expect, it } from "vitest";
import { activeTrials, reminderKind, reminderLink, reminderMessage } from "./billing-reminders";

const now = new Date(2026, 10, 22, 12, 0).getTime();
const at = (d: number, h = 12) => new Date(2026, 10, 22 + d, h).toISOString();
describe("billing reminders", () => {
  it("one day left", () => expect(reminderKind(at(1), now)).toBe("tomorrow"));
  it("due today", () => expect(reminderKind(at(0, 20), now)).toBe("today"));
  it("expired", () => expect(reminderKind(at(-1), now)).toBe("expired"));
  it("no reminder 2+ days out", () => expect(reminderKind(at(2), now)).toBeNull());
  it("opens the registered WhatsApp", () => expect(reminderLink("(11)99999-8888", "today", "Ana", false)).toMatch(/^https:\/\/wa\.me\/5511999998888\?text=/));
  it("no link without phone", () => expect(reminderLink(null, "today", "Ana", false)).toBeNull());
  it("mentions the trial", () => expect(reminderMessage("tomorrow", "Ana Souza", true)).toContain("período de teste"));
  it("lists only running trials, soonest first", () => {
    const rows = [{ status: "trial", validUntil: at(2) }, { status: "trial", validUntil: at(1) }, { status: "active", validUntil: at(1) }, { status: "trial", validUntil: at(-1) }];
    expect(activeTrials(rows, now).map((r) => r.validUntil)).toEqual([at(1), at(2)]);
  });
});

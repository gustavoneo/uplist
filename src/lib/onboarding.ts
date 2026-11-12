/** Only accounts created after this rollout see the new-account notice. */
export const ONBOARDING_START = "2026-11-12T11:32:00Z";
export const ONBOARDING_KEY = "uplist.onboarding-acknowledgement";
export const ONBOARDING_VERSION = "2026-11-12";

export function needsOnboarding(createdAt: string, acknowledgement: unknown) {
  if (Date.parse(createdAt) < Date.parse(ONBOARDING_START)) return false;
  return !(acknowledgement && typeof acknowledgement === "object" &&
    "version" in acknowledgement && acknowledgement.version === ONBOARDING_VERSION &&
    "acceptedAt" in acknowledgement && typeof acknowledgement.acceptedAt === "string" &&
    Number.isFinite(Date.parse(acknowledgement.acceptedAt)));
}
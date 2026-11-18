import { expect, it } from "vitest";
import { planChangePreview } from "./reseller";

const now = Date.parse("2026-11-18T14:00:00Z");
const expiry = "2026-12-03T14:00:00.000Z";
it.each([['start', 'pro', 1], ['pro', 'master', 1], ['start', 'master', 2]])("%s → %s costs %i and preserves expiry", (from, to, cost) => {
  expect(planChangePreview(5, to, { plan: from, status: 'active', validUntil: expiry }, now)).toMatchObject({ operation: 'upgrade', cost, remaining: 5-cost, allowed: true, expires: expiry });
});
it.each([['start', 1], ['pro', 2], ['master', 3]])("same %s renewal costs %i and adds 30 days", (plan, cost) => {
  expect(planChangePreview(5, plan, { plan, status: 'active', validUntil: expiry }, now)).toMatchObject({ operation: 'renewal', cost, expires: '2027-01-02T14:00:00.000Z' });
});
it('expired subscriptions pay full price and start 30 days now', () => {
  expect(planChangePreview(5, 'start', { plan: 'master', status: 'active', validUntil: new Date(now).toISOString() }, now)).toMatchObject({ cost: 1, allowed: true, expires: '2026-12-18T14:00:00.000Z' });
});
it.each([['pro', 'start'], ['master', 'pro'], ['master', 'start']])('blocks active downgrade %s → %s without a refund', (from, to) => {
  expect(planChangePreview(5, to, { plan: from, status: 'active', validUntil: expiry }, now)).toMatchObject({ downgrade: true, allowed: false, cost: 0, remaining: 5 });
});
it('rejects insufficient upgrade balance', () => {
  expect(planChangePreview(1, 'master', { plan: 'start', status: 'active', validUntil: expiry }, now)).toMatchObject({ cost: 2, allowed: false });
});
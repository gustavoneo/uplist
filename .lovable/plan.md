# Separate UpList direct subscriptions and reseller licensing

## Audit result

The existing reseller structure is reusable, but its licenses are not connected to app access. `checkLicense` still sends every account through Forgent; Owner and commercial management are subscription-gated; direct function/database calls do not enforce commercial expiry or device caps.

The reported `src/main.tsx` / `window.applyAttachedFileSpec` call is absent. No fake Window method will be added.

A detailed read-only audit is saved in `.lovable/reviews/commercial-license-audit.md`. The live schema has one OWNER, one commercial Master and no accepted Resellers. All 23 public application tables have RLS. **122 existing regression tests passed.** No live roles, licenses, credits, customer records or schema were modified.

## What will change

1. **Authoritative commercial identity and access**
   - Resolve OWNER → commercial Master → accepted Reseller → direct customer from the authenticated account and protected existing records.
   - OWNER can administer without a subscription; active Masters can manage commerce with any balance, including zero, without Forgent or trial provisioning.
   - Master commercial access does not grant free use of ordinary paid app features. Suspended Masters retain read-only consultation, with commercial writes blocked.
   - Resellers use their own commercial plan/status/validity, never Forgent trial, checkout or offline license fallback.
   - Pending/expired/suspended Resellers retain only their commercial status/recovery view; protected features remain blocked.
   - Authenticated invitees can view/accept invitations without requiring or starting a direct trial. An unaccepted invite does not change the user's commercial model.

2. **Preserve direct subscriptions**
   - Keep current Forgent trial, WhatsApp verification, tokens, cache, renewal links, direct plan limits and existing subscriptions unchanged.
   - Do not delete historical license data or automatically cancel external billing when someone becomes commercial.

3. **Enforce commercial limits and expiry beyond the screen**
   - Start: 50 devices; Pro: 300; Master plan: unlimited. No commercial plan grants an administrative or partner role.
   - Use shared authenticated entitlement checks, database policies/guards and account-locked device writes so direct calls, backups/restores and multiple tabs cannot bypass commercial expiry or limits.
   - Preserve customers already above a cap; allow corrections/removals but refuse additional devices until within the plan. Never delete records to satisfy a limit.
   - Keep all account ownership and existing individual feature permissions.

4. **Complete commercial presentation and credit requests**
   - Masters see balance, low/insufficient-credit notices, packages, own orders/statement and plan selection with debit/remaining balance before confirmation—not personal trial/renewal controls.
   - Packages: 5/10/20/50/100 credits for R$75/R$150/R$300/R$750/R$1,500; one credit costs R$15.
   - Master requests credits; Owner confirms money received externally and the existing transactional function credits the wallet once. No automatic checkout or mandatory resale prices.
   - Resellers see commercial plan, cap, expiry/status and responsible Master contact; renewal guidance points to the Master, not Forgent.

5. **Harden and retain transactional commerce**
   - Keep activation/renewal exclusively in the existing locked transaction: Start=1, Pro=2, Master=3 credits; 30 days from current future expiry, otherwise from activation.
   - Reject mismatched request-ID reuse; protect purchases/adjustments against duplicates, negative balances and cross-Master access.
   - Block suspended Masters' commercial writes, including invitation cancellation; retain Owner powers and reseller consent.

## Suspension policy used for this plan

Suspending a Master blocks that partner's commercial writes. Already-paid Resellers retain their own entitlement until their individual expiry unless the Owner suspends them separately; this avoids revoking paid time implicitly.

## Technical delivery and rollback

- Add compatible SQL helpers/guards/policies through a new migration; reuse existing commercial tables. Do not rename/drop tables or columns, replace the project, alter OWNER or remove historical data.
- Adapt `license.functions.ts`, the shared license types/helpers, authenticated access composition, feature preflights, commercial server functions, sidebar/subscription notices and `/revenda`/Owner commercial screens.
- Ensure commercial status is checked before profile provisioning or Central license requests. Keep identity queries session-bound and fail closed on errors.
- Document a reversal that preserves credits/history and commercial expiry safeguards. Apply changes in dependency order, with direct-account regression checks before declaring completion.

## Validation

- Separate concrete tests for all requested roles, trial/checkout exclusions, 50/300/unlimited limits, 1/2/3-credit costs, 30-day activation/future-expiry renewal/expired renewal and unchanged direct license behavior.
- Database tests for ownership isolation, pending/expired/suspended direct-call denial, device-limit writes/restores, consent without debit and semantically matched idempotency.
- Use separate real PostgreSQL connections for concurrency tests, not a single PGlite queue; verify final wallet, transaction count and validity.
- Exercise signed-in Owner, zero-balance Master and pending/active/expired Reseller views, including invite acceptance and status readback, without touching real customer playlists or debiting real wallets. Any permission-dependent check that cannot run will be reported explicitly.

## Risks

Commercial source lookup errors must not create a Forgent trial; management admission must not unlock all paid features; browser-only limits are insufficient; direct subscriptions must not be cancelled by the change; rollback must not reintroduce checkout/trial for commercial accounts. Real authenticated and concurrency checks are not yet verified.

**This delivery is the audit and plan only; implementation starts after approval.**
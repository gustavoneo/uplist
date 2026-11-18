# UpList commercial licensing audit

## Scope and reported error

Read-only audit of the application code and live application schema on 18 November 2026. No application code, live records, roles, policies, or database schema were changed.

The reported `src/main.tsx(29,7)` / `window.applyAttachedFileSpec` call does not exist in this checkout. This application uses TanStack Start rather than a `src/main.tsx` entry point. Adding a Window declaration or dummy function would hide a different problem and would not implement the attachment.

## Current live structure

- One OWNER in `user_roles`, no other administrative roles; one commercial Master; no accepted reseller accounts; no Master/Reseller overlap at the time of inspection.
- All 23 public application tables have RLS enabled. Owner administration remains protected by `is_uplist_owner()` and the compatibility alias `is_uplist_master()`.
- `profiles` retains direct-license token, cache, checked timestamp, trial end, historical payment fields, and server-written WhatsApp verification fields. Signup creates a profile, not a Forgent license. `trial_ends_at` defaults to three days even for accounts later made commercial.
- `reseller_masters` identifies the commercial partner and its active/suspended state. `reseller_credit_wallets` stores an integer, nonnegative balance. Credit orders and transactions are separate from direct subscription records.
- `reseller_accounts` stores the accepted account link, Master, plan, status and validity. `reseller_invites` stores pending invitations, expiry and consent. Commercial identities are not administrative roles.
- Customers, devices, playlists and own DNS remain account-scoped relational data, with the existing `user_store` backup mirror. The `reseller_id` on customer/device data means the owning app user, not their commercial Master; Masters must not gain access to their clients' TV credentials or operational data.

## Findings and affected surfaces

| Surface | Current behavior | Required change |
| --- | --- | --- |
| `src/lib/license.functions.ts` / `checkLicense` | Every account follows the direct-license path. Missing tokens require WhatsApp verification and can provision a Forgent trial. | Resolve authenticated OWNER → commercial Master → accepted Reseller → direct identity before consulting tokens or calling Central. Database errors must fail closed, not silently fall back to the direct model. |
| `src/lib/license.ts` | `LicenseState` has no commercial source, commercial access scope, responsible Master or authoritative device limit. Direct offline fallback can permit access without a fresh successful response. | Add explicit model/scope fields; retain direct parsing/cache behavior unchanged. Never apply Forgent offline fallback to commercial licenses. |
| Authenticated layout | All pages, including Owner and Revenda, are behind the same subscription gate. Denials always show a Forgent Pix link. | Separate commercial-management admission from paid app-feature admission; keep login and administrative authorization intact. OWNER administration and Master commercial management must not depend on a subscription. |
| `AppShell`, `MySubscription`, `LicenseWarning` | All admitted users see subscription/trial/payment presentation. | Hide personal subscription controls for commercial Masters; show commercial plan, validity, device cap and responsible Master for Resellers, without a Forgent link. Preserve direct-account presentation. |
| `/revenda`, `ResaleNavLinks` | An invitation is visible only after entering the subscription-protected shell; pending/expired accounts would otherwise be blocked from their own commercial area. | Keep a recovery/invitation surface accessible to the authenticated recipient even without a direct license. Invites alone must not convert a direct account into a commercial account or start a trial. Acceptance must invalidate license, account and navigation queries. |
| `license-plans.ts` | Frontend Start=50 MACs, Pro=300, Master=unlimited; trial=10 MACs/5 people/1 DNS; legacy Mensal=unlimited. | Reuse existing direct limits and apply exact commercial limits from backend identity. Commercial plan Master must never imply a partner or admin role. |
| Feature/portal preflight | `uplist_feature_enabled` checks feature permissions, not commercial validity; `assertAnyFeature` delegates to it. | Add commercial entitlement checks alongside existing permissions. A hidden page alone does not protect callable operations. Preserve individual overrides and Owner recovery. |
| Relational writes and browser data access | `apply_client_changes` locks the user and applies diffs, but does not enforce commercial device limits. Existing RLS checks ownership and feature permission, not commercial expiration. | Enforce expired/suspended/pending commercial access and device ceilings at the database boundary, including browser writes, restores and legacy paths. Retain ownership and non-destructive backup mirror behavior. |
| Credit purchase UI | Master wallet says purchases are coming soon. Owner can see orders, but cannot confirm them through the screen. | Add fixed credit-package requests and explicit Owner confirmation of externally received payment, using existing transactional crediting. No new checkout provider or automatic payment assertion. |

### Transactions, RLS and security

- `reseller_activate` requires an active session-owned Master, locks the Master for share, locks its wallet and target account, rejects another Master's target and suspended Resellers, and uses the unique request ID to avoid a repeated debit.
- Plan costs are already 1/2/3 credits. Validity is already `greatest(existing validity, now()) + 30 days`. Acceptance adds no validity and consumes no credits.
- Wallet/statement/order tables are client-read-only. No direct wallet mutation is available to Masters. Nonnegative constraints and transaction rollback protect balances.
- `reseller_account_guard` preserves plan/status/validity/ownership during ordinary Master edits. Owner remains a privileged exception.
- Suspended Masters cannot send invitations or activate/renew. They can still cancel an invitation in the current implementation: tighten that operation to match the requested commercial suspension rule while retaining read-only consultation.
- Request-ID handling needs stricter semantic matching: activation verifies Master and account but not the original plan; credit adjustments return a prior balance without checking whether its Master/operation/amount matches the new request. Reject mismatched reuse rather than accepting it as a duplicate.
- `reseller_confirm_order` is currently for Owner confirmation/future integration. Its `current_user = 'service_role'` branch inside a security-definer function should not be treated as a verified webhook contract. Use authenticated Owner confirmation for this delivery.
- Do not expose general cross-account profile reads. Master name/contact resolution must return only the responsible party for a session-owned accepted link.
- Real simultaneous PostgreSQL transactions have not been tested. The existing local PGlite suite executes sequentially; passing it does not prove parallel race safety.

## Compatibility constraints

No new commercial-source flag on user-editable profiles is needed: the protected role and existing commercial tables already identify the source. Resolve it server-side and database-side using the authenticated identity. Keep every old direct token/cache/payment record and do not cancel external Forgent subscriptions when an invitation is accepted.

Keep existing client data, plans, portal adapters, settings, backups, WhatsApp trial verification and account-owned IDs. New SQL helpers and restrictive policies/guard triggers should be additive, and direct-account behavior should remain the current behavior. Reverting application code must not delete commercial financial history; a reversal must retain commercial expiry protection rather than reintroducing direct trials for accepted accounts.

Master suspension will block that Master's commercial writes and leave read-only management available. Proposed policy: already-paid Resellers keep their own active entitlement until their individual expiry unless the Owner suspends them separately. This avoids silently revoking customers' paid time.

## Verification performed

Eight existing focused suites passed: **122 tests** across license parsing/warnings, direct subscription helpers, device plan limits, Owner authorization, reseller helpers, transactional credits and consent/RLS.

These tests validate existing behavior, not the new separation. No production wallet was adjusted, no invite accepted, no license provisioned and no portal write sent. Authenticated UI, real payment delivery and parallel database races were not exercised in this audit.

## Main risks

1. A commercial identity lookup failure becoming a direct trial: prevent with fail-closed lookup and precedence tests.
2. Master access accidentally granting free general app usage: enforce management-only scope; preserve independent direct licenses only when explicitly needed for general app use.
3. Expired accounts calling functions or browser data endpoints directly: cover server preflights, RLS and restore/device write paths, not just navigation.
4. An unlicensed invitee unable to accept: keep a narrow authenticated commercial recovery surface, without unlocking ordinary features.
5. Device caps enforced only in the browser or raced by multiple tabs: enforce at the account-locked database write boundary and test concurrent requests.
6. Existing customers over a newly selected cap: preserve records, block additional devices over the cap, allow corrections/deletions; never prune data.
7. Accepted commercial links hiding an existing externally paid direct subscription: preserve its records; clearly state that UpList does not cancel Forgent billing.
8. Rollback reviving commercial trial/checkout behavior: use a tested compatible reversal and retain the source/expiry guard.
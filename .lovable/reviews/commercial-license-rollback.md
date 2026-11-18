# Commercial licensing compatibility and reversal

The additive changes preserve direct license tokens/cache, historical transactions, account-owned customers/devices/playlists/DNS and existing feature overrides. Commercial identities remain exclusively in the protected existing commercial tables.

## Safe reversal procedure

1. Do not remove or clear Owner, Master or Reseller records, financial orders/statements, direct tokens or profile cache.
2. Retain `uplist_commercial_license`, commercial expiry/device guard triggers and restrictive entitlement policies. Removing these would let expired commercial accounts call protected operations directly.
3. Revert only presentation changes if needed, while retaining `checkLicense`'s commercial-before-direct resolution and management-only recovery view. Reverting the entire old license function would wrongly provision direct trials/checkout for commercial accounts.
4. Disable new credit request/confirmation UI independently if needed; preserve existing requests and idempotent transactional functions. Do not replay uncertain payment confirmations or activation writes manually.
5. Keep existing paid commercial entitlements valid until their own expiry; Master suspension affects partner writes, not individual already-paid Reseller validity.
6. To return an account to the direct model requires an explicit, separately reviewed administrative change to its commercial link, with retained audit/history and verification of its pre-existing Forgent entitlement. It is not an automatic rollback action.

## Verification status

Real PostgreSQL concurrency tests run against a local isolated schema using separate connections; shared-backend schema creation was denied. The local suite executes the applied migration SQL, rewrites only its schema/session-identity references, and removes its fixtures afterward.

Signed-in recipient invitation access and a temporary zero-balance Master credit request/readback were verified on desktop/mobile without Forgent checkout or runtime errors. Owner payment confirmation and pending/active/expired Reseller screen readback were not exercised with production sessions; their rules are covered by server/unit and real local database tests. No real Owner wallet, customer playlist or paid license was changed.
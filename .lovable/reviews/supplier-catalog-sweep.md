# Supplier catalog sweep

## Rule
The supplied 200-app catalog defaults to supplier cost plus R$ 5, while Owner overrides remain editable. Selection, access and disabled purchases do not change.

## Read and checked paths
- `activation-catalog-data.json` and `activation-store.ts`: all 200 unique supplier identities and defaults; saved overrides take priority. Nine catalog tests pass.
- `owner.apps.tsx`, `ActivationStore.tsx`: Owner catalog, search, selections, editable costs/prices, margin, save and preview share the catalog. Saving invalidates the separate storefront query.
- `owner.configuracoes.tsx`: displayed available count derives from the same catalog.
- `loja-apps.tsx`, `ActivationStorefront`, `ActivationPurchaseDialog.tsx`: selected apps display the supplied salePrice in both card and review; no separate price formula or purchase write exists.
- `activation-store.functions.ts`: authenticated Owner read/save validates all current identities, preserves other preferences; feature-admitted storefront projects sale prices only, never costs. Added new-app custom-price save/readback regression.
- `backup.ts`, `backup-data.ts`: all saved catalog preferences included in account export; restore merges by slug, preserving historical entries and explicit incoming overrides rather than resetting prices. Updated stale 195/196 test counts to 200/201; verified NUVTV retains its R$ 11/R$ 16 defaults.
- `backups.tsx`, `backup.functions.ts`: JSON/local/cloud restore uses the shared collector/restore; Excel exports customers/DNS only, not a second app price list.
- `use-login-backup.ts`, authenticated entry, `backup.server.ts`, public Central backup and daily-backup endpoints: manual, login and scheduled uploads all use the same account collector, not a catalog copy. External upload delivery was not exercised.
- `admin.ts`, `feature-access.ts`, live `uplist_feature_enabled` and `uplist_store_write_allowed`: access rules unchanged; no catalog cardinality or price calculation exists in these database functions. The generic store function is not an Owner catalog-specific guard; the existing server authorization remains unchanged in this price-only sweep.

## Verification and limits
49 tests pass across catalog, save, form, collection/restore and login backup. Preview build OK. Previous live data readback confirmed all 18 Owner selections have supplier costs and R$ 5 margins. Five new logo assets loaded with HTTP 200. No settled payments, activations, accounts, permissions or preferences were changed in this sweep.

Real Owner screen save/reload remains unavailable: requester session mint has no matching auth account and the page redirects to `/auth`. No real supplier activation, payment, or Central/Google Drive delivery was tested. The new catalog is an import of the supplied response, not live supplier synchronization.
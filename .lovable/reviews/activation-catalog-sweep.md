# Activation catalog sweep

## User rule
Ativar Apps must use the supplied 195-app list everywhere in the private store, retain Owner prices and selections, and remain closed to customers and purchases.

## Read inventory and outcomes
- `activation-catalog-data.json`, `activation-retired-slugs.json`, `activation-store.ts`: official catalog is 195 unique slugs; historical settings are accepted on reads, not new edits. Default prices and field types remain intact.
- `ActivationStore.tsx`: catalog totals, search, selection, pricing and preview derive from the same catalog. Both tabs use the same logo lookup/fallback. Purchase buttons remain disabled; no activation or receipt handler exists.
- `owner.apps.tsx`: account-keyed loading, private catalog read, unique head metadata.
- `activation-store.functions.ts`, `admin.ts`, `start.ts`: authenticated Owner check precedes reads/writes; save retains all other settings, including retired slugs. No catalog update writes were executed against existing accounts.
- `ResaleNavLinks.tsx`, `_authenticated/route.tsx`: Owner-only store navigation; authenticated entry and license checks preserved.
- `backup.ts`, `backup-data.ts`: collector/export retains the entire account store. Found restore merging arrays by `id`, whereas activation preferences use `slug`; repeated restores could duplicate preferences, exceed validation limits and show stale prices. Fixed only this key to validate and merge by slug, retaining historical settings.
- `backups.tsx`, `backup.functions.ts`: JSON/cloud restore use the shared corrected merger. Excel exports only clients/DNS and does not claim to export store configuration.
- `use-login-backup.ts`, `backup.server.ts`, `api/public/central/backup.ts`, `api/public/jobs/daily-backup.ts`: login/manual/daily/Central uploads reuse the account-scoped collector. Caller authentication remains unchanged; no uploads or schedule changes were triggered.
- `app-catalog.ts` relevant exports, `manual-apps.tsx`, Clientes and Carregar Playlists import/call sites: playlist-supported apps remain a separate list, not the activation commerce list. No new portal support is implied by the 195-app import. Existing integrations remain untouched.
- Live database function definitions `is_uplist_owner`, `uplist_store_write_allowed`, and user_store trigger definitions were inspected read-only. No activation-specific database catalog/count/RPC exists in the application's reference inventory; the count belongs to bundled catalog data. No database permissions or records were changed.
- Source search confirms `runAttachedTask` and the reported `src/pages/Index.tsx` are absent; no synthetic Window method was added.

## Verification and limitations
41 focused tests passed across activation catalog/functions, account backup collection/restoration, backup functions and login backup. New restore tests exercise 195 official preferences plus one historical setting, two consecutive restores, exact price readback and rejection before writes on invalid prices. Preview build OK.

Prior isolated browser check rendered 195 cards, searched ASSIST PRO, confirmed disabled preview purchases and no horizontal mobile overflow. Authenticated Owner save/readback is still unavailable because no auth account matches the requester. Unavailable source images retain the existing fallback; external Google Drive delivery, live restore and real activations were not run or claimed.

No existing paid/sent/refunded/closed records, permissions, settings, account selections or demonstration rows were modified.
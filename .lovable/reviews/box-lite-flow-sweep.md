# BOX LITE consistency review

Rule: BOX LITE must remain distinct wherever an application is selected or saved, send playlists through its own MAC/Device Key integration, and never imply that UpLIST can read, edit or delete its TV playlists remotely.

## Code read in this review

| User-facing surface | Sources read | Result |
|---|---|---|
| App picker, saved applications and connection | app-catalog.ts; routes/_authenticated/index.tsx | Shared catalog includes BOX LITE, original logo and Device Key input; upload-only notice before and after connection. |
| Clientes registration, editing, filtering and search | routes/_authenticated/clientes.tsx; client-directory.ts; client-directory.functions.ts | Generic app IDs and shared catalog preserve BOX LITE; both relational and legacy directory paths support it. |
| Playlist creation and same-customer replication | PlaylistDialog.tsx; ReplicatePlaylistDialog.tsx; replication.ts; authenticated/index.tsx | Name resolves from shared catalog, targets stay within the customer group, sends reuse sendPlaylistTo. |
| Portal validation and upload | portal-drivers.ts; portal.functions.ts | Own fixed api.boxlite.app host, lowercase MAC, validate_mac and device/send_playlist; authenticated admission retained. |
| Remote capabilities and synchronization | device-session.ts; authenticated/index.tsx; authenticated/clientes.tsx | Upload sessions preserve saved playlists; unsupported refresh/edit/delete controls hidden; remote reads skipped. |
| Customer-wide cleanup | device-session.ts; authenticated/clientes.tsx | Local cleanup only for upload-only applications; final notice states TV removal is required. |
| Bulk DNS | authenticated/troca-dns.tsx | Upload session sends new playlists, not remote edits; shows manual removal warnings. |
| Migration and server-change delivery | MigrationTVSend.tsx; migration-targets.ts; device-session.ts | Generic supported-app lookup and source/customer matching; explicit sending and manual old-playlist removal warning. |
| Store preview/customer storefront | ActivationStore.tsx; activation-store.ts; activation-catalog-data.json | Existing box-lite item gets the integration badge automatically; existing price, selection and audience unchanged. |
| Confirmed activation registration | activation-customer-devices.ts; gerencia-clientes.functions.ts; migration 0057 | Exact app identity reaches register_confirmed_activation_customer; BOX PRIME/BOX PLAYER cannot supply BOX LITE's MAC. |
| Account storage and relational reads | use-cloud-store.ts; relational-sync.ts; client-changes.ts; client-changes.functions.ts; migration 0018 | appId/app_id and Device Key retained in explicit changes and owner-scoped mirrors. |
| Database directory/schema | migrations 0003 and 0016 | Generic text app_id and explicit app filters; no player-specific allowlist. Source review, not live execution. |
| JSON/Excel export and manual/cloud restore | authenticated/backups.tsx; backup.ts; backup-data.ts; backup.functions.ts | IDs/key/playlists preserved; Excel uses shared app name; restore does not prune absent entries or import activation receipts. |
| First-entry, daily and Central backups | use-login-backup.ts; authenticated/route.tsx; backup.server.ts; api/public/jobs/daily-backup.ts; api/public/central/backup.ts | Shared paginated account collector; no BOX LITE exclusion. |
| Portal load smoothing | queued-portal.ts | Uses BOX LITE's registered host in the shared per-tab queue. |

No additional BOX LITE behavior gap found in these code paths. Added exact activation identity and backup round-trip regressions.

## Verification limits

- Real authenticated BOX LITE upload and TV readback remain unverified: no separately authorized test application; captured credentials were not reused and real TV playlists were not changed.
- External backup delivery, live activation, live database execution and populated signed-in screens were not exercised in this review.
- Previous live browser check confirmed the catalog entry, logo, fixed host, upload-only flag and store badge eligibility; actual entry redirected to auth.
- applyAttachedRequirements is absent from current source; the reported src/pages/Index.tsx call cannot be reproduced here.
- No paid, sent, refunded or closed records, permissions, settings, prices or example data were changed.
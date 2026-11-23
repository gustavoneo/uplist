# IPTV PLAY consistency review

Rule: IPTV PLAY must keep its own name, logo and saved application identity everywhere, upload playlists with MAC/Device Key through its own portal, and never promise unsupported remote reading, editing or deletion.

## Code reviewed now

| Surface | Sources read | Result |
|---|---|---|
| App selection, connection and recent access | app-catalog.ts; authenticated/index.tsx | Existing iptv-play identity is enabled; original logo, required connection key and upload-only notices are shared. |
| Clientes registration/editing/search/filtering | authenticated/clientes.tsx; client-directory.ts; client-directory.functions.ts | Shared catalog and exact app IDs support IPTV PLAY in both legacy and relational directory paths. |
| Playlist creation and same-customer replication | PlaylistDialog.tsx; ReplicatePlaylistDialog.tsx; replication.ts; authenticated/index.tsx | Shared catalog labels; replication remains limited to the same customer; sendPlaylistTo handles uploads. |
| Portal validation/upload | portal-drivers.ts; portal.functions.ts | Fixed api.tiviplayer.io; validate_mac and device/send_playlist with name/mac/device_key/playlist; authenticated feature admission retained. No upload retry or redirect follow. |
| Saved playlists and remote controls | authenticated/index.tsx; device-session.ts | Upload sessions preserve local lists; remote read/edit/delete/refresh controls are unavailable. |
| Clientes synchronization and customer-wide cleanup | authenticated/clientes.tsx; device-session.ts | Remote reads skipped; cleanup affects local lists only and reports manual TV removal. |
| Bulk DNS | authenticated/troca-dns.tsx | Upload sessions send new lists rather than remote edits; old-list removal warning shown. |
| Migration/server-change TV delivery | MigrationTVSend.tsx; migration-targets.ts; device-session.ts | Shared supported-driver lookup, customer matching and explicit sends; warns old lists must be removed on TV. |
| Store preview and customer storefront | ActivationStore.tsx; activation-store.ts; activation-catalog-data.json | Existing iptv-play item automatically gets the integration badge. MAC-only activation remains separate from MAC/Key playlist sending. Prices, selection and audience unchanged. |
| Confirmed activation registration | activation-customer-devices.ts; gerencia-clientes.functions.ts; migration 0057 | Exact iptv-play identity; cannot borrow IPTV PLAYER/PLAYERIO MACs. Existing confirmed-only registration contract unchanged. |
| Account storage and relational reads/writes | use-cloud-store.ts; relational-sync.ts; client-changes.ts; client-changes.functions.ts; migration 0018 | Generic appId/app_id and key preserved in explicit owner-scoped updates and backup mirror. |
| Database schema/directory | migrations 0003 and 0016 | Text app_id and exact app filters; no IPTV PLAY-specific exclusion. Migration-source review only, not live execution. |
| JSON/Excel/manual/cloud backups and restore | authenticated/backups.tsx; backup.ts; backup-data.ts; backup.functions.ts | Shared catalog names and generic IDs/key/playlists retained; restore merges and excludes activation receipts. |
| First-entry/daily/Central backup jobs | use-login-backup.ts; authenticated/route.tsx; backup.server.ts; api/public/jobs/daily-backup.ts; api/public/central/backup.ts | Shared owner-scoped paginated collector; no player-specific exclusion. |
| Portal load smoothing | queued-portal.ts | Registered fixed host uses the shared per-tab queue. |

No additional IPTV PLAY behavior gap found in these code paths. Added exact activation identity and JSON backup round-trip regressions; 129 focused tests passed.

## Verification limits

- Live browser catalog check confirms one IPTV PLAY entry, loaded original logo, fixed host, upload-only flag and store badge eligibility; actual entry redirects to auth.
- Real authenticated IPTV PLAY upload/TV result remains unverified: no separately authorized test application. Attached captured credentials are not reused and no real TV playlists are changed.
- Populated signed-in screens, live activation/database execution and external backup delivery were not exercised; those paths were reviewed in source only.
- The reported applyAttachedFileSpec call is absent from current source and cannot be reproduced here.
- No paid, sent, refunded or closed records, permissions, settings, prices or example data changed.
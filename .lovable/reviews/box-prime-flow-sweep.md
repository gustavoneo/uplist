# BOX PRIME flow consistency

Rule: BOX PRIME must be available wherever customers select an integrated application; it sends using its own MAC/Device Key API, never BOX PLAYER's API, and must not claim remote playlist reading, editing or deletion.

## Source-reviewed surfaces

| Surface | Code read | Result |
|---|---|---|
| App selection, quick registration and history | app-catalog.ts; authenticated/index.tsx | Shared catalog includes BOX PRIME and its supplied logo. |
| Clientes registration, edits, filters and search | authenticated/clientes.tsx; client-directory.ts; client-directory.functions.ts | Shared catalog and generic app IDs; Device Key remains available. |
| Individual playlist connection, creation and capabilities | authenticated/index.tsx; PlaylistDialog.tsx; portal.functions.ts; portal-drivers.ts | Fixed BOX PRIME host, lowercase MAC, existing validate_mac/send_playlist contract; upload-only warning and hidden unsupported controls. |
| Clientes sending and synchronization | authenticated/clientes.tsx; device-session.ts | Shared sending; remote reads skipped without clearing saved lists. |
| Same-customer replication | ReplicatePlaylistDialog.tsx; replication.ts; authenticated/index.tsx | Same-person targets; sends through the shared adapter. |
| Customer-wide cleanup | authenticated/clientes.tsx; device-session.ts | Upload-only local cleanup, no remote deletes; final notice requires TV cleanup. |
| Bulk DNS | authenticated/troca-dns.tsx | Upload session adds replacement lists; warns to remove old ones on TV. |
| Migration/server-change TV delivery | MigrationTVSend.tsx; migration-targets.ts; device-session.ts | Generic app IDs; safe customer matching and explicit send; warns about manual old-list removal. |
| Store and confirmed activation registration | ActivationStore.tsx; activation-store.ts; activation-catalog-data.json; activation-customer-devices.ts; gerencia-clientes.functions.ts | Existing box-prime slug receives automatic integration badge; exact app matching, no pricing/selection changes. |
| Client writes and storage | client-changes.ts; client-changes.functions.ts; use-cloud-store.ts; migrations 0003/0018 | Generic app_id survives owner-scoped writes and mirror; no catalog allowlist blocks it. |
| Database directory and activation functions | migrations 0016/0057 | Generic app IDs and exact activation slug mapping preserve BOX PRIME. Source review only, not a live database execution. |
| JSON/Excel export, manual/cloud restore | authenticated/backups.tsx; backup.ts; backup-data.ts; backup.functions.ts | App IDs/key/playlists preserved; Excel name from shared catalog; restore is add/update, no pruning. |
| First-entry and scheduled/Central backups | use-login-backup.ts; authenticated/route.tsx; backup.server.ts; api/public/jobs/daily-backup.ts; api/public/central/backup.ts | Shared owner-scoped collector preserves app_id; no player-specific exclusions. |
| Portal load smoothing | queued-portal.ts | BOX PRIME uses its registered host in the existing per-tab queue. |

No additional BOX PRIME behavior gap found in the reviewed code. Added concrete activation identity and backup round-trip regressions.

## Verification limits

- Real authenticated BOX PRIME upload/readback is unverified: no separately authorized test application; supplied captured credentials were not reused, and no real TV write was performed.
- External backup delivery, live activation and populated signed-in screens were not exercised in this sweep.
- Live catalog/logo and adapter capability checks passed in the previous turn; actual entry redirected to auth.
- executeAttachedConfig does not appear in current source; the reported src/main.tsx error cannot be reproduced here.
- No paid/sent/refunded/closed records, permissions, settings, prices or example data changed.
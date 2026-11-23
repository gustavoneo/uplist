# Original test server names — flow audit

## Rule
New test playlist names use the selected server's original name, preserving emoji, spaces, accents, punctuation and annotations. No client prefix or engine/plan label replaces it. The existing 30 UTF-16-unit input limit remains; longer names are capped without splitting surrogate pairs. Previously sent lists and history are not rewritten.

## Source-reviewed inventory

| Place | Code reviewed | Result |
| --- | --- | --- |
| Sigma server picker and create response | `src/lib/sigma-trial.ts`, `src/lib/sigma-browser.ts` | Server names are read verbatim; requests use server/package IDs. Both generators choose the selected server name rather than a response label. |
| Gerar Teste creation, result and history | `src/routes/_authenticated/gerar-teste.tsx` | New history entries retain the original name. The result passes only server name to the sending form, not customer name. Existing history remains unchanged. |
| New playlist inside Clientes | `src/routes/_authenticated/clientes.tsx`, `src/components/PlaylistDialog.tsx`, `src/components/TrialPlaylistBox.tsx` | Same original-name draft; selected TVs receive the same playlist. |
| New playlist inside Carregar Playlists | `src/routes/_authenticated/index.tsx`, `src/components/PlaylistDialog.tsx` | Uses the same generator. The open device receives `p.name`; replication passes the same playlist. |
| K-Office, Warez and ProGestor tests | `src/components/QuickPanelTrial.tsx`, `src/lib/panel-trial.ts`, trial handlers in `src/lib/panels.functions.ts` | These flows expose no internal-server picker; the named connection replaces the parser's engine placeholder before history/draft creation. Package names never replace server names. |
| Gerar Teste TV-send form | `src/components/TrialSendToDevice.tsx` | Shared name helper now preserves artwork. Existing/new devices use the same sending function. |
| Shared TV sends, upload-only fallback, reads and replication | `src/lib/device-session.ts`, send callbacks in the two screens | Sends `p.name` unchanged; local fallback and remote readback preserve returned names. Does not rewrite previously sent records. |
| App adapters | `src/lib/portal.functions.ts` save branches; save/name fields in `epic-portal.ts`, `flix-pro-portal.ts`, `ib-player-pro.ts`, `ibo-smarters.ts`, `vu-player-pro.ts`; parsers in `portal-drivers.ts` | JSON, multipart and form encoding preserve Unicode. Some existing branches trim outer whitespace only; none strip emoji, accents, apostrophes, plus signs or internal spaces. External providers may independently reject or rewrite names. |
| Per-account history/store | `src/hooks/use-cloud-store.ts` | Stores original strings as JSON; no name sanitizer. |
| Client field changes and authoritative readback | `src/lib/client-changes.ts`, `client-changes.functions.ts`, `relational-sync.ts` | Name values travel unchanged through diffs and the existing RPC and read back unchanged. |
| Database save and backup mirror | Playlist/mirror clauses in `drizzle/migrations/0018_atomic_shared_customer_edits.sql` | Uses text/JSON values verbatim. Tested locally with the existing database function, without altering live schema or data. |
| Manual JSON/Excel export and restore | `src/routes/_authenticated/backups.tsx`, `src/lib/backup.ts`, `backup-data.ts`, `backup.functions.ts` | Collection and restore retain playlist names/history; Excel joins original playlist names into a cell. |
| Central upload, scheduled backup, Central-triggered backup | `src/lib/backup.server.ts`, `src/routes/api/public/jobs/daily-backup.ts`, `src/routes/api/public/central/backup.ts` | All use the same collector and JSON encoding, without rewriting names. External delivery was not invoked. |

## Outcome and limits
No additional stripping of the supplied names was found beyond the already-corrected shared trial helpers. This sweep adds regressions for send/readback and upload-only fallback, client field diffs, backup roundtrip/history and local database mirror. Permissions, settings, sample data and live records are unchanged.

Live authenticated test creation, TV sending/readback and delivery to the external backup service remain unverified. No panel trial or TV write was performed during this audit; simulated transport tests are not evidence that every provider accepts emoji.
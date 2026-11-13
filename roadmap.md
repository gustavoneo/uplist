# Growth readiness
- [x] Align app picker tiles with equal rows, larger 48px logos and uncapped desktop height; preserve mobile list scrolling and existing app selection/search. Six existing regressions pass; sample rendering at 320/390/768/1280/1536px has 80px rows with no horizontal overflow or desktop list scrolling. Real signed-in selection remains unverified because --self has no requesting-user account; reported App.tsx/applyAttachedFileSpec is absent from source.
- [x] Refine panel cards for both appearance modes with integrated surfaces, clear status, compact controls and larger metrics; two card tests pass, sample desktop/mobile cards retain equal sizing at 1280/390/320px without overflow and sample credential editing remains functional. Real-account display is unverified without an authorized requester session; no panel behavior changed.
- [x] Add ProGestor account credits from the authenticated dashboard and getDashStats to saved-session restoration and existing synchronization; 41 focused tests pass and preview build OK. Real account readback remains unverified because --self has no matching requester account; no credentials or sessions were extracted from historical uploads. Reported applyAttachedFileSpec is absent from source.
- [x] Match compact panel reference controls and add sequential read-only 30-minute browser synchronization with pause/resume, no login replay and hidden/offline skips; 14 focused tests pass and sample cards retain equal desktop/mobile sizes. Runs only while the app is open; interval does not guarantee avoidance of provider protection. Real panel synchronization remains unverified without an authorized requester session.
- [x] Save panel credentials encrypted per account and connection after successful login; expose only username/presence, clear browser drafts and delete credentials on disconnect. Migration applied; 23 focused tests pass. Real account save/readback is unverified because the requester has no matching auth account for --self; existing sessions cannot recover old passwords, so each panel needs one new login to save its credentials.
- [x] Move panel username/password entry into each card, keeping existing connection authorization and clearing passwords after each attempt; 19 tests pass and sample desktop/mobile inline submission works without overflow. Real panel login remains unverified: no requesting-user auth account is available for --self. Reported App.tsx/executeAttachedConfig is absent.
- [x] Restyle panel cards from the light/dark references without DNS or stored passwords; restore valid saved connections once on app entry with sequential isolated read-only checks and honest expiration states. 57 focused tests pass; desktop/mobile light/dark sample card checked without overflow. Real account validation remains blocked: requester has no matching auth account for --self.
- [x] Automatically mark the playlist customer's current internal server from panel data, leaving destination and plan to the user; retain manual source filtering outside playlist editing and avoid DNS/title guesses. Real-account confirmation remains unavailable without an authorized panel session.
- [x] Isolate playlist-origin scan errors per connection so a refused unrelated session cannot prevent finding Vellaris; scan all pages, deduplicate IDs, retain ambiguity blocks and name unavailable panels when no match exists. Real Vellaris session readback remains unavailable without the requesting user's app/panel session.
- [x] Identify playlist-editor server changes by exact panel username despite alternate DNS; preserve bound connections, ambiguity blocks and explicit paid confirmation. Real-account readback is blocked because --self has no matching requesting-user account.
- [x] Add safe ProGestor connection diagnostics distinguishing login/customer-read stages, HTTP denial, timeout and transport failure without logging credentials or replaying requests; 30 focused tests pass and preview build OK. Reported Index.tsx/runAttachedTask is absent.
- [x] Resolve ProStreaming published transport failure by replacing unsupported Worker redirect mode with manual redirect rejection (previously committed and runtime-tested). Real provider login remains unverified without an authorized session.
- [x] Restrict playlist-editor server changes to the verified original panel connection and exact customer; block unknown/ambiguous origins, retain cross-panel choices only for migration and internal destinations from the bound panel. Twenty focused tests pass; preview build OK. Actual panel confirmation remains blocked: no app account matches the requester for --self and no authorized test line is available. Reported main.tsx/executeAttachedConfig is absent.
- [x] Stabilize saved panel sessions across navigation, immediate reload and multiple tabs with synchronous explicit writes, account isolation and storage-event synchronization; preserve validated Sigma login before subsequent customer reads, without storing passwords or bypassing upstream expiration. Thirty-six focused tests pass; preview build OK. Real panel expiration/session readback remains unverified without an authorized requester/panel session. Reported main.tsx/runAttachedTask is absent.
- [x] Replace migrated playlist names with the chosen internal destination for multi-named panels or the registered connection otherwise; preserve the existing playlist ID and avoid duplicates. Twenty-three focused tests pass, including X3 internal names, SlimPlus single IPTV destination, ProStreaming instead of ProGestor, and Save with the new name. Preview build OK; real-account validation remains blocked because --self has no matching requester account and no authorized paid test line is available. Reported App.tsx/executeAttachedConfig are absent.
- [x] Automatically replace the edited playlist draft after a successful import, keep its ID/name/PIN for Save, close the migration controls and avoid a separate TV send in the editor; preserve standalone migration behavior. Twenty focused tests pass; preview build OK. Real-account validation is blocked because --self has no matching requester account and no authorized paid test line is available. Reported __root.tsx/runAttachedTask is absent.
- [x] Restrict playlist-editor migration to the locked current playlist without opening panel customer lists; check the exact destination username across search pages and block duplicates before preparation and confirmation. Twenty-three focused tests pass; preview build OK. Real signed-in migration remains blocked because --self has no matching requester account and no authorized paid test line is available. Reported main.tsx/applyAttachedFileSpec are absent.
- [x] Add cross-panel migration beside internal server change in playlist editing, prefill the current M3U and offer confirmed returned lists back to the editor; keep separate permissions and paid/TV confirmations. Twenty-five focused tests pass and preview build OK; real signed-in migration is blocked by unavailable requester session and authorized paid test line.
- [x] Recover new migration lists from approval/customer M3U fields and bounded read-only polling; tolerate missing Sigma server IDs without guessing URLs or replaying writes, retain confirmed TV sending. Real migration/readback remains blocked by unavailable requester session and authorized test line.
- [x] Preload migration source customers sequentially per connection and filter automatically by name or username while typing without repeated panel scans; 28 focused tests pass, including later-page names, numeric usernames, clearing search and stale-connection handling. Preview build OK; real-account confirmation remains blocked because --self has no matching requester account.
- [x] Preserve names supplied by Sigma/ProGestor and enable explicit Sigma name search across owner-token pages, keeping username lookup available and migration IDs unchanged. Thirty-five focused tests pass; preview build OK. Actual account readback remains blocked by unavailable requester/panel session.
- [x] Diagnose Bob Player verification failure as an upstream origin outage; public Bob/IBO captcha reads currently return 200 with SVG. Translate outage messages and stop repeated failed captcha requests; no device login or TV write performed.
- [x] Add automatic paginated source customer loading and source/destination selection for panel migration, using returned or reviewed saved M3U URLs only; Sigma readback connects confirmed new lists to owner-scoped TV targets.
- [x] Offer TV sending after confirmed internal changes and Sigma migration, with selected matching devices, explicit send confirmation, separate send/save failures and uncertain-send locks; paid writes are not replayed.
- [ ] Validate real cross-panel migration and TV delivery — blocked: requester has no matching auth account for --self and no authorized paid test line/device. ProGestor source needs a returned/saved M3U link (otherwise paste it); ProGestor destination response does not expose a new M3U for safe automatic TV delivery. No endpoints or DNS/passwords were invented.
- [x] Load server-change destinations and plans automatically on entry with lifecycle guards that survive effect replay and ignore stale connections; manual refresh remains for recovery only, without write retries. Twenty-seven focused tests pass and preview build OK; real panel readback remains blocked by unavailable authorized panel session below. Reported runAttachedTask is absent from source.
- [x] Preserve returned Sigma servers when dependent plan reads fail; restore documented X3 GET plan alternatives after empty results or 404/405 only, add explicit destination refresh and identify empty /api/servers responses. Thirty-one focused tests pass; preview build OK. Reported main.tsx/applyAttachedRequirements are absent.
- [ ] Verify actual missing-destination response and recovery in the user's Sigma account — blocked: no authorized requester app/panel session or captured /api/servers response; tested failure/recovery fixtures, not a real panel read or paid move.
- [x] Simplify panel selection and distinguish internal Troca de Servidor from Migração (M3U); always load customers independently of destination metadata without server-count/modality-name gates, keep actual-plan validation and explicit confirmation. Twenty-seven focused tests pass; preview build OK. Reported main.tsx/applyAttachedFileSpec are absent; signed-out browser redirects to auth, while real-account checks remain blocked by unavailable requester session/test line as below.
- [x] Distinguish HTTP 403 access denial, HTTP 419 session refusal and HTTP 422 validation with request-stage evidence, without retrying or exposing response secrets; 22 focused tests pass and preview build OK. Reported src/main.tsx and implementAttachedRequirements are absent.
- [ ] Resolve actual reported Sigma login refusal — blocked: no authorized app session or exact panel error response; screenshot alone does not identify which HTTP status or login stage failed. Login request payload remains unchanged.
- [x] Persist Sigma connections per account in this browser without passwords; 20 tests cover reload, independent servers, disconnect, account isolation and existing Sigma actions; preview build OK. The reported executeAttachedConfig call is absent from current source.
- [ ] Verify saved Sigma connection and customer readback with a real signed-in account after browser reload — blocked: --self has no matching requesting-user account; no real panel credentials supplied. Saved sessions remain subject to panel expiry.
- [x] Replace X3-only menus and manual-token workflows with generic named-connection migration and internal server changes; share account-keyed tab sessions across navigation, keep panel+migration grants, capability checks, batch results, new-list copying and explicit TV sends. Fifty-one focused tests pass; preview build OK.
- [ ] Verify generic signed-in server selection, real internal move and TV readback — blocked: --self has no matching requester account, and no authorized paid test line/device was supplied. Sigma writes are experimental; ProGestor internal changes and Koffice actions remain unavailable until their contracts are validated.
- [x] Add experimental named-server Sigma migration inside Painéis using the existing X3 batch contract, explicit paid confirmation, per-request panel+migration authorization and no write retries; remove prefilled panel URL. Twenty-nine focused tests pass; preview build OK.
- [ ] Verify real Sigma migration cost/list readback and paid approval — blocked: requester has no matching app account for --self; sign in in preview and validate the Sigma contract on a test line. No real migration or TV update performed; these endpoints remain experimental despite user-confirmed login/client reads.
- [x] Prepare an explicitly experimental Sigma browser login with fixed SlimPlus/X3/Vellaris origins, per-account/per-instance page-memory sessions, permission checks and clear Cloudflare/CORS failures; 24 focused tests pass and preview build OK. Reported Window methods are absent; no dummy globals added.
- [ ] Validate real Sigma login and customer readback — blocked: no authorized app session; actual browser diagnostic against SlimPlus fails at cross-origin/protection boundary. No successful login claimed, no passwords persisted and no paid writes attempted.
- [x] Separate panel engines from named server connections; preserve existing sessions and individually selected ProGestor migration destinations, with unavailable adapters clearly marked. Fifteen panel tests passed; latest preview build OK.
- [ ] Verify multi-server creation and migration destination selection signed in — blocked: --self has no matching app account. No paid writes attempted. Sigma/Koffice and other ProGestor domains need verified adapters; only their registration is available. Signed-out desktop/mobile redirects work; browser reports recoverable hydration errors on auth.
- [x] Add Painéis with an account-owned encrypted ProGestor session, paginated customer reads, Sigma/Koffice catalog entries and individual Master grants; only Master has access initially. Sigma/Koffice remain unavailable pending verified login contracts.
- [x] Pass 39 focused panel/admin/access tests for denial before provider calls, account-bound session encryption, safe metadata and native pagination; preview build OK and signed-out desktop/mobile access redirects without runtime errors.
- [ ] Verify real signed-in ProGestor login/list and Master permission controls — blocked: no authorized preview session (--self has no matching app account); user must sign in inside the preview and enter their panel login. No real paid migration was attempted; migration/TV update and Sigma/Koffice login require further verified contracts.
- [x] Add a shared per-tab browser portal queue (3 total, 1 per host, 350ms start spacing, 100 waiting), covering manual and batch calls without automatically replaying writes; 21 queue/adapter/driver regressions passed. This smooths per-tab traffic, not aggregate traffic across users.
- [ ] Verify real signed-in queued portal login/send/readback — blocked: no authorized preview session or test device; no real TV playlists were changed.
- [x] Replace whole-list client saves on all screens with field-level device/playlist changes in an owner-locked transaction; preserve the legacy backup mirror and surface failures.
- [x] Pass 66 regressions including actual SQL execution for stale independent edits, targeted deletes, shared customer edits, child preservation, transaction rollback and owner isolation; preview build OK and signed-out /clientes goes to /auth without runtime errors.
- [ ] Verify signed-in atomic client changes and readback — blocked: --self finds no requesting-user account and no authorized Master session is available; sign in inside the preview. No production customer data was changed during tests.
- [x] Add owner-scoped database search and customer pagination on Clientes (25/50), keeping complete device groups, global plan counts and lazy full-list writes with the backup mirror.
- [x] Pass 52 search/storage/backup/plan regression tests including >1000 device reads; confirm directory RPC is security invoker with no public/anon execute and signed-out /clientes redirects to /auth without runtime errors.
- [ ] Verify real signed-in directory search, page navigation and edit readback — blocked: --self reports no matching account and the designated Master session remains unavailable; user must sign in inside the preview. No production edits were performed during verification.
- [x] Reinforce manual/cloud/automatic/local backups with one paginated owner-scoped collector using authoritative relational Clients/DNS after cutover; preserve other saved rows and handle read/status-write failures without false success.
- [x] Restore through authenticated server functions with feature preflight, add/update-only relational writes and merged legacy mirror, including nested playlists; preserve legacy DNS before cutover.
- [x] Validate completeness, read failures, >1000-row pagination, account isolation, repeat restores and feature denial with focused tests; preview build OK. Inspect existing daily schedule (06:00 UTC) without changing its contract or triggering account uploads.
- [ ] Verify signed-in cloud upload/export and authorized restore readback — blocked: the designated Master session cannot be minted by this workspace member and --self has no matching app account; sign in as gustavoneo@gmail.com in the preview. Latest backup/storage regression run: 32 tests passed; no production backup or restore was triggered.

# Master administration
- [x] Expose Troca de Servidor individual grant/block/reset in Master using the existing protected painel-x3 permission, separate from Migração; menu and authenticated owner/instance preflight require this permission plus Painéis. Real Master UI save/readback remains blocked by unavailable requester session as below.
- [x] Allow Master to grant Migração to selected accounts alongside Personalização, preserving account-owned X3 tokens and default denial for unselected accounts; verify 31 focused permission tests and applied database rules. Signed-in UI confirmation remains blocked by unavailable authorized session below.
- [x] Expand Master overview with active-user/access indicators, individual feature overrides and reset-to-default, per-account counts/activity, ranking and daily access reporting; preserve Forgent subscriptions and server-side protection. Pass 44 tests, verify protected grants/RLS and signed-out desktop/mobile redirects.
- [x] Approve the exclusive internal panel scope; subscriptions remain in Forgent.
- [x] Implement server-enforced Master access, account overview, notices, common-area availability and transactional audit history.
- [x] Pass 46 focused tests; verify unique Master constraint, read-only role/audit grants, audit triggers and signed-out redirects on desktop/mobile; preview build OK.
- [x] Resolve restricted Master access by granting the sole Master role to the verified account gustavoneo@gmail.com; read back the grant and pass all 15 administration security tests.
- [ ] Verify Master publication/withdrawal, individual grants/blocks, settings and audit readback in the real signed-in UI, plus ordinary-account denial — blocked: session minting for the designated account requires a workspace admin/owner and --self has no matching account; user must sign in as the Master in the preview. The exclusive role is granted.

# WhatsApp verification before trial
- [x] Add automatic phone masking, complete-number validation, number confirmation, Central error forwarding and correction without signing out; 10 focused tests passed and preview build OK. Real delivery remains blocked below.
- [x] Require an account-scoped WhatsApp code before provisioning a new trial; keep existing licenses unchanged.
- [x] Store verified phone server-side, enforce the 60-second resend cooldown, and handle Central errors without unlocking access.
- [x] Run focused verification and license regression tests; sign-in preview renders without runtime errors.
- [ ] Verify real WhatsApp delivery and trial creation — blocked: requester has no matching app account for managed sign-in and no authorized test phone was supplied.

# New-account renewal reminder
- [x] Diagnose shared browser dismissals hiding a valid reminder for another account and scope dismissal to its owner.
- [x] Pass 38 regression tests for account changes, daily reminders, due-day protection and new-account acknowledgement.
- [ ] Verify with a real signed-in new account — blocked: no app account matches requester for managed sign-in.

# New-account notice
- [x] Show the supplied notice for new registrations, including Google accounts, and save acknowledgement per account before continuing.
- [x] Pass 8 tests covering account cutoff, saved confirmation, repeat visits, and read/save retries; preview build OK.
- [ ] Verify a real new-account confirmation and mobile presentation — blocked: requester has no matching app account for managed sign-in; isolated browser rendering did not complete.

# DNS Própria relational migration
- [x] Read and write DNS through the relational store for migrated accounts, retaining the legacy backup copy.
- [x] Verify all four DNS identities against originals; 20 focused tests cover preservation, repeat saves, deletion, fallback, and account-scoped access.
- [ ] Verify saved DNS in the signed-in screen — blocked: requester has no matching app account; sign-in in preview needed.

# SMART IPTV PLAYER integration
- [x] Add supplied logo and the official API using the existing upload-only driver, separate from SMART IPTV PLAY.
- [x] Validate 19 focused tests, official MAC lookup (accepted), and supplied logo availability (240 × 240).
- [ ] Verify real TV delivery — blocked: no authorization to send or change the supplied TV playlist during verification.
# EPIC PLAY removal
- [x] Remove EPIC PLAY from active app pickers without deleting saved clients or their app identity.
- [x] Confirm reported src/pages/Index.tsx and implementAttachedRequirements are absent from this project.
# EPIC PLAY integration
- [x] Enable supplied logo and implement official login/list/add/update/delete contract.
- [x] Pass 18 focused tests and verify official login plus empty paginated list with supplied device; no TV changes made.
- [x] Confirm reported Index.tsx and applyAttachedFileSpec do not exist; current preview build OK and sign-in screen has no runtime errors.
- [ ] Verify signed-in EPIC picker and TV write/readback — blocked: no app account matches requester for managed sign-in; no authorization to change TV playlists during verification.
# DREAM TV integration
- [x] Enable the existing catalog entry and supplied logo with the shared upload-page driver.
- [x] Run 11 driver tests, assert enabled picker membership, confirm preview build and logo rendering.
- [ ] Verify signed-in picker and real TV delivery — blocked: no account matches the requesting user for preview sign-in; no authorized test device provided.
# License warning update
- [x] Parse Central due days and allowed status.
- [x] Add progressive pinned warning and preserve suspension.
- [x] Test rules and verify the warning display with simulated Central responses on desktop/mobile.
- [ ] Verify a real Central reminder in the signed-in app — blocked: requesting user has no matching account available for managed preview sign-in.
# Bulk DNS change
- [x] Troca de DNS page in menu with auto code reading for IBO/Bob.
- [ ] Try on Gustavo's TVs — needs the user to run it signed in.
# Client actions
- [x] Scroll to playlists after opening a client device or successfully connecting an app; focused tests cover connection/reconnection and reduced motion.
- [ ] Verify automatic playlist scrolling with a real connected device — blocked: requesting user has no matching account for managed preview sign-in.
- [x] Keep mobile edit dialogs above the on-screen keyboard; simulated visible heights of 420 and 340 px keep fields above the keyboard. Physical-phone confirmation remains with the user.
- [x] Fix button overflow and create playlists directly on Clientes with shared form and multi-TV sending; isolated dialog checked at 320, 390 and 1280 px without overflow.
- [x] Put Clientes first, add client editing, and open Nova playlist from each saved device.
- [x] Run focused tests (6 passed) and confirm preview builds.
- [ ] Verify client actions signed in — blocked: no app account matches the requesting user for managed preview sign-in.
# Relational cutover completion
- [x] Confirm every account holding clients/DNS is on the new storage; switch empty accounts and make new accounts start there (9/9 accounts, default on).
- [ ] Retire the legacy JSON copy after signed-in validation and observation without issues — user chose to retain the safety copy and validate first; removal is not authorized now.

- [x] Oferecer envio da nova lista ao app do cliente ao concluir migração (Sigma e ProGestor)
- [x] Corrigir conexão ProGestor no site publicado (servidor recusava o modo de redirecionamento)

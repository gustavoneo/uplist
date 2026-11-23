<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Supplier reservation precedes sale Pix; only fresh confirmed cancellation permits explicit replacement, retaining paid sales and preventing duplicate activation.
- Master WhatsApp self-service reuses reseller_masters.contact_phone through authenticated own-active-Master reads and contact-only writes; save separately from Pix so contact never requires a payment token or credits.
- Commercial comparison cards derive fixed device/DNS benefits from license-plans; Master-specific supplementary benefits stay in owner-scoped Pix settings and are exposed only to linked clients, never changing entitlement or payment operations.
- Preserve normalized referral codes in public Google/email callback URLs and signed-out redirects, and await authenticated claiming before protected entry/license reads; storage is supplementary and transport failures stop entry so callbacks cannot accidentally enter direct billing.
- Owner and Master management screens share master-refresh styling; resale overviews use MasterOverview with existing-data attention lists/charts; Pix dialog has scoped tokens/full wrapping code; payment operations stay unchanged.
- Mercado Pago Pix uses authenticated own-order functions and fixed REST hosts; only provider-verified BRL Pix amounts/identity enter service-only locked settlement. Signed webhooks and authenticated polling share idempotent settlement; stable order keys prevent duplicate charges, and manual confirmation cannot credit provider orders.
- Lock editor imports to one M3U to prevent unrelated migrations.
- M3U diagnostics share the bounded Xtream reader between server and browser; direct HTTPS/CORS reads run only after an authenticated feature-admitted test returns a gateway/transport failure, never for permission, credential or expiry failures, so fallback cannot bypass app admission.
- Keep customer phone formatting in formatPhone so client entry points share the same rules.
- Use owner-scoped panel_servers IDs for each named connection; fixed adapters prevent arbitrary-host requests.
- Browser portal calls use queuedPortalAction: bound total/host concurrency and start spacing in one per-tab queue; never put cross-request promise queues in Worker module state, and never automatically retry writes because delivery may already have occurred. This is load smoothing, not a distributed rate-limit/security boundary.
- Initialize appearance before first paint through the tested script in src/lib/theme.ts; this prevents flashes while respecting saved theme choices.
- Master administration uses a unique protected role and authenticated server authorization before privileged reads; settings, notices and transactional audit have separate RLS-protected tables so ordinary accounts cannot gain administrative access.
- Individual feature overrides take precedence over global settings; shared portal operations accept any related enabled area, RLS protects feature-owned writes, and daily authenticated area visits (not action counts) power Master usage reports without collecting device credentials.
- Panel actions require paineis plus migracao for imports or painel-x3 for server changes, with owner/instance preflight; restore account-keyed Sigma sessions after hydration, never passwords, and require confirmation without paid-write retries.
- Server functions live in `src/lib/*.functions.ts`, never under `src/server/` — the client import guard blocks that folder.
- Per-account data (clients, history) is saved through `useCloudStore` (user_store table, one row per user+key, RLS by owner) so accounts never mix; app pages live under `src/routes/_authenticated/`, which also enforces the trial/subscription gate via `checkLicense` in `src/lib/license.functions.ts`.
- The player app list (names, logo URLs, direct-API flag) lives only in `src/lib/app-catalog.ts`; keeping a single list stops the picker and saved clients from drifting apart.
- Official player portals are reached only through `portalAction` in `src/lib/portal.functions.ts`, with per-app hosts in `src/lib/portal-drivers.ts`; the browser cannot call these portals directly, and the fixed host list keeps the server from being used as an open relay.
- Central response parsing and warning urgency live in `src/lib/license.ts`; `LicenseWarning` measures its height for the shell's sticky offsets so multiline reminders never overlap navigation.
- Renewal dismissals retain the date/day value and a separate account owner in browser storage; legacy ownerless dismissals are ignored so switching accounts never hides another user's warning.
- Portal verification codes (IBO/Bob captcha) are read automatically by rendering the SVG to PNG in the browser (`src/lib/captcha-image.ts`) and sending it to the authenticated `solveCaptcha` server function; the AI key stays server-side.
- Background device logins (bulk DNS, multi-TV playlist send) go through `src/lib/device-session.ts` (`autoLogin`, `sendPlaylistTo`) so captcha auto-read and portal calls stay in one place.
- Playlist creation uses the shared `PlaylistDialog` on Clientes and Carregar Playlists; Clientes sends via `sendPlaylistTo` without navigation so portal login and multi-TV sending stay centralized.
- Mobile dialogs track VisualViewport height and offset in the shared DialogContent so the keyboard cannot cover forms; desktop dialog positioning stays unchanged.
- Successful connections trigger usePlaylistScroll at the app card (details above, playlists below); connection revisions separate it from edits/refreshes.
- Backups: per-account backup = all user_store rows; cloud sync via src/lib/backup.server.ts, restore merges lists by id and never deletes.
- Authenticated app entry triggers one nonblocking owner-scoped Central backup after license and feature admission; keep deduplication in the mounted browser hook, not Worker state, so navigation/token refresh never replays uploads and account changes stay isolated.
- All backup exports share the paginated owner-scoped collector in src/lib/backup-data.ts, overlaying relational Clients/DNS after cutover; authenticated restores add/update authoritative rows without pruning, then mirror merged data.
- Integrate upload-only players through the existing quick driver with `uploadPage: true`; this preserves MAC/Device Key sending without claiming support for reading, editing, or deleting TV playlists.
- EPIC PLAY uses its own tested request adapter through authenticated portalAction, with device-key sessions and paginated reads, because its API differs from QuickPlayer.
- Customer data moving to relational tables (customers/devices/playlists/own_dns, reseller_id = auth.uid() RLS); clients are read from relational tables when profiles.migrated_to_relational is true and always dual-written to user_store, so cutover is reversible by clearing the flag.
- Clientes reads owner-scoped pages; client edits on every screen use field diffs and explicit IDs through apply_client_changes, an owner-locked security-invoker transaction that checks stale fields and rebuilds the backup mirror; never save browser arrays or prune absent rows, and keep plan counts global.
- Clientes primes its initial directory in the loader and uses non-suspending queries with previous data for subsequent filters/pages so typing never unmounts the search field.
- Own DNS uses the same account cutover flag through useCloudStore; preserve legacy IDs, serialize relational-first saves with a user_store backup mirror, and disable edits until the authoritative read succeeds to prevent destructive empty saves.
- New-account notices wrap the authenticated gate and persist a versioned acknowledgement with an awaited owner-scoped user_store write; the rollout cutoff preserves existing accounts and save failures never unlock the gate.
- New trials require Central reverse WhatsApp confirmation (customer sends a Central-issued code; server polls status) through authenticated server functions; verification IDs and timestamps are server-written and account-bound so browser inputs cannot bypass verification.
- WhatsApp confirmation shares a browser-safe phone schema and mask with server validation so generation accepts the same complete numbers on both sides.
- Panel UI uses shared availability checks so registration never implies adapter support.
- Global administration belongs only to the single OWNER row in user_roles (check constraint + unique role); is_uplist_master() is a legacy alias of is_uplist_owner() so existing RLS keeps working, and commercial MASTER/RESELLER roles must live in separate reseller tables, never user_roles, so they can never gain admin privileges.
- Reseller commerce lives in reseller_* tables: wallets/statements are read-only to clients and change only through security-definer functions (row locks + request_id idempotency), and a guard trigger keeps masters from setting reseller status/validity/plan directly, so credits cannot be bypassed or double-spent.
- Reseller links require existing-account invite acceptance or a one-use Master-issued registration token consumed after verified email confirmation; both use private security-definer helpers and server identity, so Masters cannot link accounts directly or bypass activation credits.
- Reseller management (/revenda for Masters/unlinked invitees, /owner/revendedores for Owner) uses src/lib/reseller.functions.ts; linked clients enter UpLIST and Minha Assinatura. Server reads use caller RLS; admin resolves only already-visible IDs' emails.
- Resolve commercial entitlement before direct license provisioning; keep management-only access separate, and enforce commercial expiry/device caps through database guards and restrictive RLS so direct calls cannot bypass the screen.
- Master removal uses an Owner-only row-locked RPC to clear commercial history at zero balance; linked resellers block deletion and login/client data stays intact.
- OwnerTabs covers subscribers, apps and settings; /rede-revenda uses its own presentation shell and shared OwnerResellersPage under existing admission/server authorization, so separating navigation never changes commercial access or writes. Settings never expose secret values.
- In-app notifications (NotificationCenter) merge published announcements and server-scoped recent signups (Owner: all; commercial Master: own referrals); read/deleted state lives in owner-scoped user_store keys so popups and the bell share one source.

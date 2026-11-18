# Master invitation flow review

## Rule
A partner registered through an Owner invitation becomes a commercial Master and enters Revenda, without direct WhatsApp trial or Forgent subscription. A commercial Master never becomes platform Owner. Email confirmation stays enabled.

## Surfaces read in this review
- Owner → Revendedores → Masters: both existing-account promotion and new invite issuance/cancellation call Owner-checked functions. Correct; existing promotion preserved.
- `MasterRegistrationInvites`: email-bound generation, copying, expiry display and confirmed cancellation. Correct. Links are manually shared, not automatically emailed by this screen.
- `/cadastro-master`: name/password only, fixed invite email, no phone, confirmed-session acceptance. Fixed initial confirmation check to tolerate delayed session hydration through bounded read-only polling; never retries acceptance writes.
- `/auth`: password login, existing signed-in entry and inline Google completion previously always entered `/`. Fixed these paths to use server-resolved identity and enter `/revenda` for Masters. Ordinary signup remains unchanged.
- `__root` / `start`: one identity-transition listener and bearer attachment retained. Full-page OAuth at `/` remains safely handled by the authenticated commercial license gate; no direct provisioning for a Master.
- Authenticated gate and `NewAccountNotice`: confirmation notice remains required; management routes do not run license/trial provisioning. Removed Master-only "Abrir UpList" link that led back to a management-only access screen. Direct accounts/Owner/Resellers retain their links.
- `/revenda`: reads Master identity/status/wallet; zero balance permits management and suspension blocks write controls. Correct.
- `ResaleNavLinks`, `AppShell`, `MySubscription`, license reminders: commercial nav uses server identity; Owner/Master personal billing is hidden; commercial renewals do not use Forgent. Correct.
- `license.functions`, `phone.functions`: commercial identity resolves before profile/direct provisioning and blocks trial verification. Correct.
- `reseller.functions`: issue/list/cancel require Owner, public lookup exposes only minimal details with full token, acceptance uses caller's session. Correct.
- Live database functions: `handle_new_user`, `reseller_create_master_invite`, `reseller_read_master_invite`, `reseller_cancel_master_invite`, `reseller_accept_master_invite`, `reseller_master_signup_invite`, `reseller_master_guard`, `reseller_master_wallet`, `uplist_commercial_license`, `uplist_commercial_app_allowed`, `uplist_commercial_store_allowed`, `uplist_feature_enabled`; read live definitions supplied by database knowledge. Invitation writes use locked rows/email confirmation; commercial role remains separate and wallet starts at zero. Correct.
- Client/panel/DNS data guards (`apply_client_changes`, device/store guards and restrictive RLS) deny app writes for management-only Masters. Correct; unchanged.
- Login backup (`useLoginBackup`, `syncBackupNow`) skips management and requires feature admission. Correct.
- Scheduled and Central backup entry points, `backupAllAccounts`, `collectAccountBackup`: preserve owner-scoped data; never create licenses or restore commercial roles/invites. Correct; no uploads invoked.
- Master deletion: accepted registration invite cannot recreate a deleted Master (acceptance requires an existing Master for replay; signup trigger only runs at creation/first confirmation). Existing closed invite history remains unchanged.

## Verification boundaries
Regression tests cover signup, delayed confirmation hydration, normal/social Master re-entry, database invitation consumption and commercial-before-direct licensing. Invalid-invite desktop/mobile rendering was checked in the previous turn.
Live Owner issuance → real email delivery → confirmation → Revenda remains unverified: no matching requester account or authorized Owner session. No real emails, paid records, settled invitations, wallets, settings or customer data were changed during this sweep. Profile-storage and immediate-login choices remain unanswered; name is currently Auth display metadata and email confirmation remains on.
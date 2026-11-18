# Management visual consistency review

## Rule
Owner and commercial management must visibly use the redesigned workspace, retain mobile readability and the saved appearance, and preserve existing actions, access and commercial records.

## Code-read inventory
- `/master`: redesigned workspace, metric band, vertical desktop navigation, responsive tabs, search and current editors. Removed duplicate activity totals and daily values below the new chart, retaining ranking and recent account activity.
- `/owner` and `/owner/`: protected parent plus redirect to `/master`; no separate old dashboard.
- `/owner/revendedores`: redesigned workspace across overview, Masters, clients, movements, purchases and invitations. Existing confirmations and contact/description editing remain intact.
- `/revenda`: active and suspended Master use the redesigned workspace across overview, clients, invites, credits and statement. Unlinked invitees retain the separate consent screen; linked clients redirect to the app and must not receive management UI.
- Master registration invitations and client registration links: sections/table inherit workspace styling; cancel/archive confirmations unchanged.
- Fixed referral list: removed old floating section treatment so it aligns with the redesigned workspace. Referral behavior unchanged.
- Credit packages and custom quantity: aligned package accents with the workspace; exact prices, discounts and request confirmation unchanged.
- Commercial plan summary: changed the old card treatment to an unframed comparison band. Plan costs, limits and validity unchanged.
- Contact, credit, payment, deletion, cancellation and plan-change dialogs: shared accessible Dialog/AlertDialog presentations remain separate overlays; no authorization or write behavior changed.
- AppShell desktop/mini/mobile, ResaleNavLinks and account-entry: all point to the same redesigned routes; ordinary app navigation intentionally unchanged.
- AppearanceToggle and theme initialization: preserve the saved dark/light choice; dashboard colors remain scoped to management.
- `/owner/apps` and ActivationStore: separate private activation catalog, intentionally not a reseller dashboard redesign; access and purchases remain disabled as previously specified.
- admin.functions: account totals, usage report, audit, announcements and permission updates unchanged; privileged reads remain Owner-authorized.
- reseller.functions: profile, Master/Owner panel reads and existing credit/contact/invite writes unchanged; no new data writes from the visual redesign.
- useLoginBackup and daily-backup route: existing admitted-entry/cron collection unchanged; management styling does not trigger backups or commercial actions.
- Database definitions read: master_usage_report and usage grants (0008/0010), Owner-only legacy alias (0028), wallet adjustment/order confirmation (0029), sent invitation archival (0037), description editing (0043) and activation/renewal/upgrade transaction (0044). These do not render a dashboard and require no visual changes; no migration or live data write performed.

## Validation limits
Prior isolated verification checked 18 populated views at 320/390/1280 in both themes. It verifies presentation, not live account authorization or real payment/write readback. Live Owner/Master verification remains unavailable without an authorized session. The quoted implementAttachedRequirements symbol is absent from this project.

Sweep validation: 75 focused tests passed, including selected-account permission edits, commercial entry, credit prices, theme, directory filters and Master management rendering. The updated Master views were captured by the existing route test; responsive checks were rerun over 18 isolated views in both themes. Owner snapshots come from the prior redesign verification, so the removal of repeated Owner totals was verified by code read, not a fresh signed-in browser render. Latest preview build is OK.

No settled payments, sent invitations, accounts, settings or permissions were modified.
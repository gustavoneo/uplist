# Partner app code verification

## User rule
Partner apps must show the exact code the panel generated, never the field hint `(Campo 1)`. Preserve leading zeros, and do not invent codes for apps requiring only username/password.

## Code-reviewed entry points
- `src/routes/_authenticated/gerar-teste.tsx`: new Sigma test result, reopened history, per-field copying, per-app copying, full-message copying and WhatsApp all now use normalized app data; both copying paths use a shared clean app message. Code rows are absent for credential-only players.
- `src/lib/sigma-trial.ts`: numbered field hints were reproduced as `(Campo`; shared parsing now consumes the entire label before the actual value. Tests verify Aurex, 00460, credential-only Roku/Play Store players, saved-block recovery and downloader exclusion.
- `src/lib/sigma-browser.ts`, `sigmaTrial.playlistText`: reads the Portuguese filled customer template; read failure returns empty text so the existing package-template fallback works. No write retry or code substitution.
- `src/components/TrialPlaylistBox.tsx`: embedded generator in customer/device playlist creation hands back M3U/name and saves history with no partner apps. It never displays or copies partner codes; no affected parser here.
- `src/components/QuickPanelTrial.tsx`: K-Office, Warez and ProGestor tests return username/password/list data without partner-app code cards; unaffected.
- `src/lib/panel-trial.ts`: non-Sigma result parsers expose credentials, M3U and optional extra information, not this partner-app code format; unaffected.

There are no additional references to `PartnerApp`, `parsePartnerApps` or `partnerSection` outside the shared parser/tests and dedicated generator. This is presentation parsing of returned templates; no background job or database function interprets partner codes. Existing saved raw blocks are reparsed in memory only, with no history rewrite, provider action, permission, settings or payment changes.

## Verification and limitation
41 parser regression tests passed. Live UI/provider verification is blocked because session minting finds no auth account matching the requester; no auth gate bypass or real test creation attempted. Root architecture note was skipped because its rule budget is full.
# Compact navigation sweep

## User rule
The menu should stay organized and readable on desktop and mobile, with every permitted option reachable, Clientes before Carregar Playlists, and collapse/appearance/account controls still available.

## Code read and outcomes
- `AppShell.tsx`: desktop expanded/mini and mobile drawer share grouped navigation and account footer. Fixed unnamed icon-only links, unbounded custom logos, missing commercial/Owner mobile page labels, and the empty Gestão heading shown to ordinary accounts. Narrow layouts keep scroll inside navigation when height is insufficient; footer controls remain reachable.
- `ResaleNavLinks.tsx`: shared desktop/mobile/mini commercial links use compact design-system buttons; added explicit accessible names and show the group heading only when this account has management links. Role visibility unchanged.
- `account-entry.ts`, `admin.ts`, `AdministrativeAccess.tsx`: existing commercial identity and feature rules remain intact. Ordinary linked clients do not gain Revenda; Owner visibility and individual feature availability are unchanged.
- `_authenticated/route.tsx`: shared shell used by app pages; separate Revenda management top controls remain a small wrapping row. No admission, license or backup trigger changed.
- `AppearanceToggle.tsx`, `theme.ts`: saved light/dark controls and pre-paint appearance initialization stay unchanged. Browser check confirmed theme selection writes the existing storage key.
- `owner.tsx`, `owner.index.tsx`: Owner protection and existing administration redirect unchanged.
- Revenda navigation/header at `revenda.tsx:90-103`, Owner Revendedores at `owner.revendedores.tsx:65-85`, Owner administration at `master.tsx:50-64`: inspected their separate tab/navigation presentation; they do not duplicate the crowded sidebar. Existing grid/wrapping tabs and return controls retained; no unrelated page redesign.
- Search found no other application sidebar; pagination/breadcrumb navigation are unrelated and unchanged. No background job or database function renders the menu; no database or scheduled-job changes are needed for this presentation rule.
- Reported `src/pages/Index.tsx`/`applyAttachedRequirements` is absent; no fake Window method added.

## Verification
39 tests passed: feature visibility, commercial entry, saved theme and authenticated admission regressions. Preview build OK.

Isolated browser shell with an Owner display fixture checked 14 links, collapse/expand, named Clientes link in mini mode, drawer open, theme save, drawer close after selection and widths 320/390/497 without horizontal overflow. Screenshots inspected for mini and mobile/light views. At 1280x800 some inner navigation scrolling remains necessary; at 390x844 the menu fits. No live credentials, roles or account data were changed.

Real authenticated Owner/account-specific navigation is still unverified: requester has no matching auth account. The isolated test shows presentation only, not production role authorization or a real destination-page readback.
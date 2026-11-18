# Management palette sweep

## Rule
Owner and resale dashboard decoration must use the approved blue, gray, black and white palette without changing the layout, saved light/dark mode, access or commercial records.

## Places read and outcome
- `/master`: metric band, active tab, activity bars, ranking progress, notices, account controls and settings use shared dashboard colors. Neutralized the decorative unconfirmed-phone indicator border.
- `/owner/revendedores`: overview, Masters, clients, statement, purchases and invites share dashboard tokens. Pending attention icons changed from decorative yellow to gray; real expired/suspended/destructive states retain their safety indication.
- `/revenda`: overview network progress, credits, packages, custom quantities, plans and invites share dashboard colors. Corrected the discount text in the separate purchase dialog to `text-primary`: it is portaled outside the workspace and therefore previously inherited the app's green success color.
- CreditPurchaseOptions: discount preview now uses primary blue directly, not a green success semantic; package blue/gray accents unchanged.
- CommercialOverview and DashboardActivity: blue/gray bars and browser-native progress values are explicitly themed; confirmed amounts inherit the workspace's blue success token.
- MasterInsights: native progress has explicit blue rendering in Chromium and Firefox rules; existing compact Owner display retained.
- MasterRegistrationInvites, ResellerRegistrationLinks, MasterReferralLink: shared blue actions and neutral sections; no green/pink decoration found.
- ResellerPlanSummary and ResellerUI: blue/gray/foreground accents, blue active badges and neutral pending badges. Red destructive status badges retained intentionally.
- ResellerContactDialog and shared Dialog/AlertDialog: use the app's existing blue primary buttons and theme surfaces. No global dialog styles changed. Destructive confirmations remain red.
- Button and Select hover/focus: workspace now defines blue-soft accent and blue accent foreground instead of inheriting the app's orange dark-mode accent.
- `/owner` protected layout and `/owner/` redirect: no alternative old-color dashboard.
- AppearanceToggle and initial theme: saved appearance retained; no storage preference changes.
- AppShell, ResaleNavLinks and account-entry: existing app blue/neutral navigation, route destinations unchanged; outside dashboard scope.
- `/owner/apps` and ActivationStore: separate private catalog, not the requested dashboard decoration. Supplier logos and warning that purchases are disabled remain unchanged.
- Login backup hook and scheduled backup route: no presentation or dashboard color dependency; unchanged.
- Administrative and reseller server reads/RPC call sites: return data, not colors; unchanged. Previously audited database definitions (usage, Owner alias, credit adjustment/payment confirmation, invitation archival, description edits and upgrades) have no presentation dependency; no migration or data mutation needed.

## Verification boundary
Live authorized Owner/Master flows remain unverified without an authorized session. Isolated desktop/mobile screenshots and computed styles verify presentation only. No settled payment, invitation, account, preference or permission was changed.

31 focused tests passed (commercial routing/rendering, individual permissions, credit pricing and saved theme). Responsive checks passed for 18 isolated populated views at 320/390/1280 in both themes. Separate computed-style checks confirmed blue workspace primary/hover and blue discount outside the workspace; screenshots reviewed in both themes. Latest preview build is OK. No live purchase or payment was created.
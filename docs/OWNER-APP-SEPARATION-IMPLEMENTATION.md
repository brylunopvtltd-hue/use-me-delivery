# USE ME Owner Admin App — Standalone Separation

Status: implemented in the pull-request branch; not yet deployed to Production.

## Architecture
- `/owner` and every `/owner/*` route are served from the dedicated `/owner-app.html` entry point.
- Public storefront `/index.html` remains a separate entry point and is not rendered around the Owner workspace.
- The Owner app has its own top bar, Owner-only navigation shell, module workspace, mobile navigation drawer and sign-in screen.
- The Owner app has its own installable manifest (`/owner-manifest.webmanifest`) with `start_url: /owner` and standalone display mode.
- Service-worker navigation caching stores the Owner app shell separately from the public website shell.
- Password reset requests initiated from the Owner app return to `/owner`.

## Owner modules
Overview, Orders, Shops, Products, Users & Staff, Announcements, Promotions, Finance, B2B, Delivery, Settings, Security & Audit, and Reports & Analytics.

## Security boundaries
- Supabase authentication remains the same.
- The existing `my_useme_role` Owner authorization check remains the gate for private Owner data.
- The separate page is presentation and routing isolation only; it does not replace RLS or server-side RPC authorization.
- No production database schema, customer data, RLS policies, grants, or secrets are changed by this UI separation.

## Static verification completed
- Owner app HTML is bundled in the Worker asset map.
- Every local CSS/JS/manifest reference in the Owner app resolves to a bundled asset.
- No public Website header, global location bar, or public Website shell is included in the Owner app HTML.
- 131 HTML IDs scanned; no duplicate IDs found.
- `/owner` and `/owner/*` route mapping points to the Owner app shell.
- Owner PWA manifest uses standalone display mode and starts at `/owner`.
- Service-worker cache version is bumped and Owner navigation fallback is separate from the public Website fallback.
- Asset manifest refreshed.

## Still required before Production
- Browser-based authenticated Owner login test.
- Test all 13 modules and every action using the production Owner account or a safe test account.
- Verify desktop and mobile layout on real devices.
- Verify deep links, back/forward navigation, sign-out and password recovery.
- Deploy only after release review and explicit Production approval.

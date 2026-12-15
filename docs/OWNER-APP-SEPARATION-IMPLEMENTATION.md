# USE ME Owner Admin App — Standalone Separation

Status: deployed to Production on 2026-12-15.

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

## Production deployment
- Cloudflare Worker: `use-me-superapp-web`
- Active Worker Version: `163`
- Version ID: `08072c91-b274-45f7-bdbc-62bfa4882782`
- Deployment ID: `38fb5660-110b-44b4-9421-76f44052f6c9`
- Traffic allocation: `100%`
- Deployed: `2026-12-15T11:38:23.935449Z`
- Existing `GMAIL_APP_PASSWORD` secret binding was verified still present after deployment.
- The release used the content-only Worker upload endpoint; no Worker bindings or production Supabase database settings/data were changed.
- Browser-authenticated Owner login and full desktop/mobile page-by-page E2E remain pending.


## Follow-up fixes and Production deployment — Version 164
- Fixed Owner auth bootstrap to read the top-level lexical `usemeDb` client rather than `window.usemeDb`.
- Initial session state is read with `auth.getSession()`; sign-in and sign-out changes synchronize the Owner login card through `auth.onAuthStateChange`.
- Restricted the Owner PWA manifest `id`, `start_url`, and `scope` to `/owner`.
- Refreshed the archived Worker asset bundle and SHA-256 manifest; all 68 asset entries remain aligned.
- Production deployment completed with explicit approval on 2026-12-15.
- Active Worker Version: `164`; Version ID: `149bdfa9-602b-4b3f-9805-f86cac1ffe13`.
- Deployment ID: `94010258-9e92-4cbe-991f-f0333ff68a72`; traffic allocation: `100%`.
- Confirmed the deployed Worker source contains the login fix and Owner-only manifest scope.
- Confirmed the `GMAIL_APP_PASSWORD` secret binding remains present after upload.
- Production Supabase schema, data, RLS, Auth settings and secrets were not modified.
- Authenticated Owner sign-in/action E2E and full 13-module page-by-page QA remain pending; this deployment does not mark Phase 11 complete.

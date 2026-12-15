# USE ME v1.0 — Source Audit Findings

Date: 2026-12-15
Branch: `release/v1.0-preparation`
Android application ID: `lk.useme.app`

## Finding: release source is not yet ready

The branch's root `index.html` is a legacy standalone ordering prototype. It does not represent the live USE ME Super App described by the production Worker inventory. Its visible brand header also still uses an older product label.

The legacy page includes a client-side admin PIN check and direct WhatsApp order handoff. A client-side PIN is not a secure owner authentication system and must not be carried into a production Android release. This audit intentionally does not reproduce the credential value.

The branch tree does not yet contain the complete 61-file deployed Worker asset set. The currently deployed application includes customer storefront and owner-dashboard functionality that cannot be safely reconstructed by wrapping this legacy page.

## Required next work

1. Export the exact deployed Worker asset bundle using an authenticated, read-only Cloudflare workflow.
2. Inventory each asset and compute checksums; compare against the current branch.
3. Import the verified source/assets into this preparation branch only, retaining a dated baseline.
4. Inspect the live app's manifest, service worker, navigation, authentication, role checks, and backend calls.
5. Remove or replace legacy client-side admin access patterns; rely on verified server-side authorization.
6. Add Capacitor only after the real application bundle has been reconciled.
7. Build and test an AAB only after the complete source is available and the customer/owner flows pass QA.

## Production safety

No production Worker deployment, Supabase migration, database write, storage deletion, or user-data change was performed during this audit. No secrets or signing material should be committed to this repository or embedded in the app.

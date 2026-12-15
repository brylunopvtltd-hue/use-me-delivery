# USE ME Super App — Version 1.0 Release Preparation

Status: preparation branch only. Production Cloudflare Worker and Supabase data have not been changed.

## Confirmed product branding
- Customer-facing app name and Play Store display name: **USE ME**.
- Use **USE ME** consistently for the launcher label, splash screen, app title, and customer-facing brand text.
- Do not use “USE ME Delivery” as the main product name. Delivery is a service within USE ME, not the app name.
- Permanent Android application ID confirmed by the owner: `lk.useme.app`. Preserve this ID for all future releases.

## Current verified baseline
- Production web app: https://use-me-superapp-web.bryluno-zunora.workers.dev/
- Production Cloudflare Worker: use-me-superapp-web
- Supabase project ref: woytuayeuyfvucttvosw (reported healthy during read-only inspection)
- Deployed Worker bundle contains 61 static assets, including the current index.html, manifest.webmanifest, sw.js, customer storefront, owner dashboard, checkout, promotions, finance workflows, maps, delivery-fee and dispatch modules.
- The deployed HTML currently references Supabase JS v2 from jsDelivr.
- Existing deployed manifest identifies the app as "USE ME Super App".
- GitHub source repo: brylunopvtltd-hue/use-me-delivery. The preparation branch currently contains a small legacy prototype and feature modules/docs; it is not yet a complete source mirror of the live 61-asset app.
- A reproducible offline extractor is now committed at `scripts/extract-worker-assets.mjs`; it can reconstruct the 61-file static asset tree and SHA-256 manifest from the archived Worker bundle. The extracted tree has not yet been generated and verified.
- The roadmap for v1.1, v1.2 and v2.0 is tracked in `docs/USE-ME-PRODUCT-ROADMAP-V1.1-V1.2-V2.0.md`; v1.1 regression coverage is tracked in `docs/USE-ME-V1.1-REGRESSION-TEST-PLAN.md`.
- Separate APK repo: brylunopvtltd-hue/use-me-delivery-apk (currently only index.html and manifest.json; this is an older small prototype and is not the release source of truth).

## Release architecture
1. Keep the current Cloudflare + Supabase production service as the backend and web delivery layer.
2. Reconcile the GitHub source with the exact currently deployed 61-asset Worker bundle before packaging Android. Do not assume the old APK repository is current.
3. Package the verified web app as an Android app (recommended Capacitor wrapper) with a stable package/application ID and Play App Signing-compatible signing setup.
4. Use remote configuration for server-controlled values and feature flags (maintenance banner, enabled service modules, delivery fees, campaign settings, announcement text, minimum supported app version). Do not remotely download/execute new native code or arbitrary JavaScript as an app update mechanism.
5. Native code, permissions, SDKs, app icon/splash, target SDK changes and other binary changes require a new signed AAB and Play Console release.
6. Preserve Bike Ride and Three-Wheeler Ride as Coming Soon; do not expose them as orderable services in v1.0.

## Version 1.0 release gates
- [ ] Confirm business/domain choice; current workers.dev URL can be used for the first release if no custom domain is available.
- [x] Identify and preserve the stable Android application ID before first Play upload: `lk.useme.app`.
- [ ] Reconcile all 61 deployed assets with version-controlled source; record checksums and backup. The current branch `index.html` is an older standalone prototype, not the live release app.
- [ ] Review auth, owner/staff role checks, RLS policies and SECURITY DEFINER RPC grants; fix only after a documented review and backup.
- [ ] Verify customer, seller, owner and staff journeys using test accounts.
- [ ] Test order placement, order status updates, delivery fee quote, payment receipt upload, notifications, location permission and offline/error states.
- [ ] Prepare privacy policy, terms, support contact, data safety declarations, app access instructions and store listing assets.
- [ ] Build a signed Android App Bundle (AAB), test on physical devices, then use Play Console internal testing before production.
- [ ] Confirm rollback and backend backup/restore procedures.

## Safety constraints
- No production Worker deployment, database migration, storage deletion, user-data modification, credential export or secret embedding as part of preparation.
- Never put Supabase service-role keys, private API keys, signing keys or passwords in the app bundle or public repository.
- All release code changes should remain on this preparation branch until reviewed and tested.

- Source reconstruction is now complete on the preparation branch: the archived 61-asset Worker map has been expanded into `release-source/live/`, with a SHA-256 manifest and reviewed release overlays preserved.
- GitHub Actions workflow `.github/workflows/reconcile-useme-source.yml` performs the offline reconstruction and runs `scripts/verify-useme-release.mjs`; latest verification completed successfully.
- This does not mean browser QA or Play Store release gates are complete. Production Worker and Supabase remain unchanged.

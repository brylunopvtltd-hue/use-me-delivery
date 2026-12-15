# USE ME — Release QA checkpoint (2026-12-15)

Branch: `release/v1.0-preparation`  
Reviewed commit: `fa30b68faacd58a091fc5f05b3a06a985e730d75`  
Scope: read-only source inspection and CI verification. No Production deployment or Supabase writes.

## Results

| Check | Result | Evidence / limitation |
|---|---|---|
| GitHub Actions source reconstruction | PASS | Workflow run #31 completed successfully; all steps succeeded. |
| Canonical release entrypoint | PASS | `release-source/live/index.html` is the reconstructed app entrypoint (114,500 bytes). |
| Legacy root entrypoint warning | NOTE | Root `index.html` is a separate legacy standalone prototype; it is not the canonical 61-asset Worker app. Do not package or deploy the root file as the Super App. |
| HTML IDs | PASS | 433 IDs scanned in canonical entrypoint; no duplicate IDs found. |
| Account page structure | PASS (static) | Canonical HTML has separate Sign in / Create account tabs, Forgot password and password-reset UI. |
| Shop registration separation | PASS (static) | Dedicated `shopApply` page, visitor sign-in notice, and initially hidden application form. Core JS hides the form for signed-out users and reveals it only for an authenticated user. |
| Owner / Staff navigation | PASS (static) | Owner and Team workspace menu links start hidden; role-aware scripts control visibility. |
| Cache references | PASS (static) | Canonical entrypoint references the current auth, page-isolation, owner-isolation and team-menu script cache keys. |
| JavaScript syntax and release verifier | PASS (CI) | Workflow successfully ran `node --check` on the five reviewed JS assets and `scripts/verify-useme-release.mjs`. |
| Mobile / Desktop visual browser QA | BLOCKED | No isolated preview deployment/browser session is available for the Release branch. Production was intentionally not changed to create a preview. |
| Registration, email verification, sign-in/out, password recovery | NOT RUN | No non-production Supabase environment and test accounts are available. Do not use real customer accounts for release testing. |
| Customer / Seller / Staff / Owner role journey QA | NOT RUN | Requires non-production test identities and browser session. |

## Confirmed canonical paths

- App entrypoint: `release-source/live/index.html`
- Core: `release-source/live/assets/useme-core-perf1.js`
- Page workflows: `release-source/live/assets/useme-phase4.js`
- Owner: `release-source/live/assets/useme-owner-center.js`
- Team: `release-source/live/assets/useme-team.js`
- Auth styling: `release-source/live/assets/useme-auth-simple-v1.css`

## Release decision

**Not approved for Production yet.** Static checks pass, but visual browser QA and safe end-to-end authentication/role tests remain release gates. The legacy root `index.html` must not be mistaken for the canonical app entrypoint.

## Next safe step

Create or identify an isolated non-production preview environment with test accounts, then run mobile and desktop visual checks and Customer, Seller, Staff and Owner journeys. Production Worker, production Supabase data, secrets and signing material must remain untouched.

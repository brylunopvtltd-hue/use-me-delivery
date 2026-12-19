# USE ME — Phase-One Launch Cleanup

Date: 19 December 2026

## Production change

- Worker: `use-me-superapp-web`
- Production URL: https://use-me-superapp-web.bryluno-zunora.workers.dev/
- Cloudflare deployment: `fbfa890f-42cc-4685-b928-76714646f64e`
- Worker version: `a28cd845-f649-4716-a721-8eddc17622d6`
- Traffic allocation read-back: 100%

## Customer-facing cleanup

A small, reversible CSS-only cleanup was added to the live homepage:

1. Hide Bike Ride and Three Wheeler tiles from the primary home service grid; they remain future services and are not bookable.
2. Hide Wholesale/B2B links from customer navigation until the full buyer-to-owner workflow passes launch QA.
3. Hide homepage category tiles that do not currently have products listed by active shops. Categories with active product listings remain visible.
4. Bump the service-worker cache version to force clients to refresh the homepage.

No customer data, orders, products, stock, payment settings, or database permissions were changed by this release.

## Verification

- Worker deployment API reports the new version at 100% traffic.
- Worker source read-back confirms the cleanup CSS and service-worker cache version.
- Worker settings read-back confirms the existing secret binding remains present.
- Browser visual regression and authenticated checkout tests have not yet been run after this deployment.

## Launch blockers still open

- Both currently registered shops have zero products with positive stock that are marked sellable.
- USE ME has 28 product records, including catalogue-only supplier references; product photos must pass the existing Storage-backed publish guard before catalogue items become sellable.
- Six marketplace orders remain pending with bank-transfer status awaiting confirmation. They must be reviewed; do not delete or mark paid without verification.
- PayHere remains disabled; bank transfer and COD are enabled.
- Push subscriptions are zero and automated push dispatch is not configured.
- Full authenticated customer, owner, seller and checkout regression tests remain outstanding.

## Source-of-truth warning

The GitHub root `index.html` is an older standalone page, not the current production Super App. Do not deploy it over the live Worker. The complete current production bundle remains deployed directly to Cloudflare and needs a proper source-control consolidation before future broad code changes.

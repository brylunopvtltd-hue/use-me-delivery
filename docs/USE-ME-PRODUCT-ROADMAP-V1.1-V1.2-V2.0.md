# USE ME Product Roadmap — v1.1, v1.2 and v2.0

Status: active planning on `release/v1.0-preparation`. This roadmap does not authorize production deployments, database writes, migrations, payment activation, or customer-data changes.

## Product principles
- Product and Play Store name: **USE ME**.
- Android application ID: `lk.useme.app` (permanent).
- Preserve existing customer, seller, owner and staff workflows.
- Real data and server-side authorization only. No demo products, fabricated ratings, fake tracking, or non-functional settings.
- Bike Ride and Three Wheeler Ride remain **Coming Soon** until explicitly launched.
- Any new feature must include loading, empty, error, success and permission-denied states, plus mobile QA.
- Production changes require a reviewed release, backup/rollback plan and explicit owner approval.

## Version 1.0 — Release foundation
Purpose: reconcile the deployed Cloudflare app into a reproducible source tree and prove the existing critical journeys before Play Store submission.

Acceptance gates:
- Reconcile and checksum all deployed assets.
- Reproduce the web build from version-controlled source.
- Verify customer, seller, owner and staff roles using test accounts.
- Test checkout, order submission, parcel quote/approval, payment verification, refunds, stock changes and notifications.
- Complete phone/tablet/desktop visual QA, accessibility, privacy/store disclosures and signed Android internal testing.

## Version 1.1 — Bug fixes and reliability
Purpose: make every existing enabled feature predictable, secure and resilient before expanding the product.

Priority work:
1. Authentication: registration/login validation, session restoration, sign-out, expired-session handling and clear retry messages.
2. Cart and checkout: prevent duplicate submissions, validate stock and price again on the server, make order creation idempotent, and show a clear final confirmation.
3. Orders: verify legal status transitions, event timestamps, cancellation rules and reliable order history refresh.
4. Parcel/delivery: validate address and pin input, preserve draft vs submitted state, require owner quote confirmation, and prevent a draft from appearing as a placed order.
5. Seller workflow: verify application approval, shop ownership checks, product photo/price/stock validation and seller-only order visibility.
6. Owner/staff permissions: test every sensitive action against server-side role checks; hide unauthorized controls but never rely on UI hiding as security.
7. Finance: verify payment receipt review, refunds, commissions, settlements and report totals against source records.
8. Notifications/support: correct unread counts, retry/error states and ownership/privacy boundaries.
9. Mobile UI: fix overflow, broken tap targets, keyboard overlap, sticky navigation, modal sizing and inconsistent design tokens.
10. Performance/accessibility: reduce unnecessary CSS/JS, improve image loading, focus visibility, labels, reduced motion and slow-network handling.

Required evidence: reproducible bug cases, regression tests, role-denial tests and phone-sized screenshots. No broad database permission changes without function-by-function review.

## Version 1.2 — New features
Purpose: add customer and merchant value on top of a stable v1.1 foundation.

Candidate features, subject to backend and operational readiness:
1. Saved addresses with labels, edit/delete and explicit default selection.
2. Customer notification preferences (order updates, promotions and service announcements separately).
3. Wishlist/saved products backed by the signed-in customer account.
4. Reorder from a previous eligible order, with fresh price and stock validation.
5. Seller product management improvements: image gallery, low-stock indicators and clearer order preparation states.
6. Seller performance summaries based only on that seller's real orders and settlements.
7. Support tickets with reference numbers, status history and customer-visible replies.
8. Referral/reward ledger with transparent eligibility, earned/redeemed history and abuse controls; launch only when reward rules and settlement are implemented.
9. Sinhala/Tamil/English language selection with reviewed translations and persistence.
10. Configurable offers/coupons only when server-side eligibility, expiry, usage limits and order totals are enforced.

Every feature must have a real persistence model, authorization rules, failure states and test coverage before being shown as available. Otherwise it stays hidden or labelled Coming Soon.

## Version 2.0 — Major upgrade
Purpose: evolve USE ME into a more scalable, polished multi-service platform without destabilizing the current production service.

Candidate architecture and product upgrades:
1. Modular frontend architecture with shared design tokens, reusable components and isolated service modules.
2. Native Android shell using Capacitor, with verified deep links, secure session handling, permission prompts and push-notification integration.
3. Improved dispatch and delivery operations: driver/dispatcher roles, assignment lifecycle, proof of delivery and consent-based location updates.
4. Real-time order/dispatch updates backed by server events; never simulate live movement.
5. Payment-provider integration with server-side verification, reconciliation, refunds and clear payment states.
6. Expanded marketplace capabilities (including multi-shop checkout only after split-order, fee, refund and fulfilment rules are designed).
7. B2B ordering, repeat purchasing and business account controls where supported by actual operations.
8. Owner analytics with auditable metrics, export controls and scoped staff access.
9. Offline-resilient read views and safe retry queues for supported customer actions; never silently duplicate orders or payments.
10. Observability, automated regression tests, staged rollout, crash monitoring and rollback controls.

Version 2.0 scope is not a promise that every candidate ships together. Each module needs a technical design, migration plan (if any), threat review, operational owner and acceptance tests.

## Release governance
- Work in feature branches or isolated release overlays; keep production untouched during development.
- No production Worker deployment, Supabase migration, payment activation, secret export or destructive data operation without explicit approval.
- Preserve the current application ID `lk.useme.app`.
- Keep version numbers and Play Store versionCode monotonic; finalize exact versionCode values at build time.
- Do not mark a feature complete until implementation, server authorization, automated tests and device QA all pass.

## Current execution order
1. Finish v1.0 source reconciliation and asset integrity checks.
2. Complete v1.1 high-risk bug fixes first: authentication, order idempotency, stock, parcel state, RBAC and finance.
3. Run customer/seller/owner/staff regression tests and visual QA.
4. Start v1.2 features incrementally, prioritizing saved addresses, notification preferences, support tickets and seller tooling.
5. Design v2.0 architecture only after v1.1 reliability evidence is available.

# USE ME v1.1 — Regression Test Plan

Status: test plan created; execution requires dedicated test accounts and a non-production test environment. Do not use real customer accounts or production money movements as test data.

## Test roles
- Guest (signed out)
- Customer
- Seller applicant (pending approval)
- Approved seller
- Staff with limited permissions
- Owner

## Critical journey matrix

| Area | Test cases | Pass condition |
|---|---|---|
| Authentication | Register, login, invalid credentials, expired session, refresh, sign out | Correct validation and session state; no private page/data leaks |
| Seller onboarding | Apply, pending state, owner approve/reject, approved seller access | Only owner can approve; pending seller cannot publish |
| Product management | Create/edit product, invalid price, image upload failure, stock update | Seller can manage only their own shop; invalid data rejected server-side |
| Marketplace | Browse approved shops, unavailable product, stock race, price change | Only approved/available listings shown; server revalidates current price and stock |
| Cart/checkout | Empty cart, one-shop rule, address missing, double tap, network retry | No duplicate order; explicit validation and final confirmation |
| Order lifecycle | Accept, prepare, dispatch, complete, cancel, refund request | Only allowed transitions; timestamps and history are accurate |
| Parcel request | Save draft, submit, owner quote, customer accept/decline, cancel | Draft is not an order; final fee is explicit; each transition is auditable |
| Payment | COD, receipt upload, invalid receipt, bank verification, refund decision | UI distinguishes submitted, verified, collected, refunded and pending states |
| Finance | Commission snapshot, seller settlement, report totals | Totals reconcile to verified source records; existing orders are not silently repriced |
| Notifications | New order event, read/unread, retry, preference opt-out | Only intended recipient sees message; unread count remains consistent |
| Location | Deny permission, approximate pin, GPS unavailable, revoke consent | No forced page-load permission; user can continue with supported manual entry |
| Support | Create request, reply, close/reopen | Customer sees only own ticket; staff scope is enforced |
| Owner/staff RBAC | Attempt each sensitive action with every role | Server denies unauthorized calls even if client UI is manipulated |

## Mobile and accessibility checks
- 320px, 360px, 390px and 430px viewport widths.
- Android keyboard open on login, address, search, checkout and support forms.
- No horizontal page overflow or controls hidden behind bottom navigation.
- Buttons and inputs have accessible names and visible focus states.
- Color contrast, text zoom, reduced motion and screen-reader labels.
- Slow 3G, offline, reconnect, timeout and server-error behavior.
- No fake live location, fabricated ratings, demo inventory or success messages before server confirmation.

## Evidence required per test
Record: build/commit SHA, environment, role, test data identifier (non-sensitive), steps, expected result, actual result, screenshot or log reference, pass/fail, defect ID.

## Current known release-branch evidence
- Finance workflow IIFE parse issue corrected and parse-checked.
- Owner reports styling restored through a scoped stylesheet.
- 20 local JavaScript files passed classic-script syntax validation in the previous static audit.
- Duplicate HTML IDs: none found in the previous static audit.
- Asset references: 21 JS and 31 CSS references in archived HTML all resolve to the 61-file asset map.
- Full real-browser journey tests: not yet executed.
- Role-based live tests: not yet executed.
- Production database changes: none.

## Release blockers
Any duplicate order/payment, unauthorized data access, stock oversell, false payment/refund state, seller cross-tenant access, customer location disclosure, broken login, or irrecoverable checkout error blocks release until fixed and retested.


## Additional notification-dispatch audit (2026-12-15)

- Owner notification queue trigger exists and only enqueues order-linked notifications for profiles whose role is `owner` and who have an enabled push subscription.
- The expected `useme_push_dispatch_config` row with `id=1` is absent.
- Current read-only counts: 0 push jobs, 0 push subscriptions, 0 enabled subscriptions, 0 dispatch-config rows.
- Four Supabase Edge Functions are listed; none is a push dispatcher. The deployed Worker asset inventory previously searched also had no references to the queue RPCs.
- `pg_cron` is not installed; `pg_net` is installed in the public schema.
- Push claim/complete RPCs are callable by `anon` but validate a server-only key hash. Do not bulk-revoke grants until the intended caller is located.
- **Push delivery test status: BLOCKED / NOT RUN.** Locate the server-side dispatcher and provision/test its secret only in an isolated non-production environment before claiming push delivery works.
- Detailed findings: `docs/USE-ME-PUSH-NOTIFICATION-AUDIT.md`.


## Additional refund tenant-isolation regression (2026-12-15)

A policy-level cross-seller visibility defect was identified: the original customer INSERT policy checked ownership of the order but did not require the refund row's `shop_id` to match the order's `shop_id`. Because sellers read refund rows scoped by `shop_id`, a mismatched reference could expose a refund request to an unrelated seller.

Prepared, but **not applied**, SQL correction:
`release-source/migrations/20261215_v11_refund_shop_scope.sql`

Review:
`docs/USE-ME-V1.1-REFUND-TENANT-ISOLATION-REVIEW.md`

Required tests in a non-production environment:
- Correct customer/order/shop insert allowed.
- Same customer's order with another shop_id denied.
- Another customer's order denied.
- NULL shop_id denied.
- Seller cannot read another shop's refund request.
- Customer refund RPC, seller recommendation and owner decision flows remain functional.

No exploit was executed and no production data or policy was changed.


### Refund INSERT hardening — final prepared approach

The deployed Worker bundle was checked: customer refund submission uses the validated `useme_customer_request_refund` SECURITY DEFINER RPC; no direct `.insert()` on `useme_refund_requests` was found. The table nevertheless grants INSERT to `anon` and `authenticated`, allowing callers to bypass the RPC's order/payment/status/amount checks and server-derived shop ID.

The prepared migration was therefore strengthened. It now revokes direct INSERT from `anon` and `authenticated` and drops the weak customer INSERT policy, while preserving authenticated EXECUTE on the validated RPC and all read policies. The RPC is owned by `postgres` and remains executable by `authenticated`.

Use the migration and review above as the authoritative fix. The earlier suggestion to replace the INSERT policy with a more detailed `WITH CHECK` is superseded.

Required isolated tests now include direct INSERT denial for both roles, successful RPC refund request for an eligible order, all RPC rejection cases, and seller/owner visibility and decision workflows.


## Bank-transfer lifecycle regression (2026-12-15)

Review found that direct INSERT privileges on `useme_payment_submissions` bypassed the validated RPC, and the customer payment-method/submission RPCs did not consistently reject closed orders or duplicate pending submissions.

Prepared migration:
`release-source/migrations/20261215_v11_bank_transfer_hardening.sql`

Detailed review:
`docs/USE-ME-V1.1-BANK-TRANSFER-REVIEW.md`

The patch restricts customer submissions to the validated RPC, rejects closed-order payment changes/submissions, requires an eligible bank-transfer state and a real private receipt object in the caller/order path, and prevents duplicate pending submissions.

Required isolated regression: valid bank transfer, cancelled/delivered order denial, duplicate submission denial, wrong amount/state/method denial, missing/foreign receipt denial, retry after rejection, Owner verification, private receipt visibility, and unchanged COD flow.

This patch is prepared only; no production database changes were made.


## Product source and settlement metadata regression (2026-12-15)

Read-only audit found that seller product RLS allows management of the seller's own products, while the existing trigger protected commission fields only. The order-item snapshot and seller settlement RPC use `useme_product_source` to determine which items enter partner settlements. Internal `purchase_cost_lkr` and `seller_agreed_lkr` metadata were also not covered by the existing trigger.

Prepared migration:
`release-source/migrations/20261215_v11_product_financial_metadata_guard.sql`

Detailed review:
`docs/USE-ME-V1.1-PRODUCT-SETTLEMENT-METADATA-REVIEW.md`

Required isolated tests: seller default product creation; reject seller-supplied non-partner source, cost/agreed metadata and non-default commission; allow ordinary listing edits; reject protected-field updates; allow Owner updates; verify order-item snapshots and settlement totals against synthetic orders.

Patch is prepared only. No production database changes or product/order data changes were made. SQL execution and behavioral tests remain pending.


## Owner / Staff RBAC and Finance security regression (2026-12-15)

Read-only review completed for V4 role permissions, legacy limited staff flags, owner finance RPCs and seller settlement RLS.

Detailed review:
`docs/USE-ME-V1.1-OWNER-STAFF-FINANCE-SECURITY-REVIEW.md`

Static checks found:
- V4 permission checks enforce active membership/assignment, role status, expiry and exact resource scope.
- V4 management tables have Owner read policies and no authenticated direct write policies in the inspected catalog.
- Legacy catalogue/announcement actions require Owner or the corresponding staff flag.
- Seller settlement rows are readable only by the matching shop owner; settlement write policy is Owner-only.
- Owner settlement/refund/payment RPCs inspected include server-side Owner checks.
- All 86 public SECURITY DEFINER functions have a fixed function-level search_path.
- Eight RLS/no-policy internal tables have no anon/authenticated grants in the inspected catalog; advisor INFO is expected for service-only tables.

Limitations and follow-up:
- Current project has zero V4 staff memberships/assignments, so no live role-account test was possible.
- Security advisor still reports pg_net in public schema and leaked-password protection disabled; these require separate controlled hardening review.
- Bank transfer review currently does not branch on a cancelled order after submission. A real transfer may still need reconciliation, so define the cancelled-order payment/refund workflow before modifying the RPC. Current read-only count of bank transfers pending verification on closed orders is zero.

Required isolated role and finance regression cases are listed in the detailed review. No production data, SQL, policies, grants, Auth settings or extensions were changed.


## Authentication and session security regression (2026-12-15)

Read-only review:
`docs/USE-ME-V1.1-AUTHENTICATION-SESSION-SECURITY-REVIEW.md`

Static review findings:
- Signup trigger assigns the `customer` role server-side; user metadata does not choose a role.
- Customer profile self-insert/update policies bind row ID to `auth.uid()` and require `role='customer'`; owner administration requires `is_owner()`.
- All 3 current Auth users have profiles; no missing/orphan profile rows were found.
- Current aggregate counts: 3 confirmed Auth users, 5 sessions, 0 enrolled MFA factors. No personal account/session details were collected.
- Customer app supports password login/signup, signup confirmation resend, email magic-link login, sign-out and auth-state refresh.
- No customer password-reset/update flow was found in the reviewed app source.
- Password login handler lacks try/catch and pending-button protection.
- Magic-link login permits account creation and can create a profile with an empty display name.
- Supabase Security Advisor reports leaked-password protection disabled.
- Auth dashboard settings (password policy, confirmation toggle, redirect allow-list, SMTP, rate limits/CAPTCHA, session lifetime/refresh behavior and MFA policy) could not be read through the available management connector.

Required isolated tests:
- Customer signup with valid/invalid email, short password, short display name and duplicate account.
- Verify email confirmation and resend behavior; ensure messages do not reveal whether an email is registered.
- Password login success, wrong password, malformed email, offline/network timeout, repeated taps and server error.
- Magic-link login for existing user and new user; validate redirect allow-list and required profile completion.
- Password recovery request, allowed redirect, valid/expired/reused recovery link, password update, sign-in with new password and rejection of old password.
- Session persistence across refresh/reopen, token refresh, expired session, sign-out and attempted access to private pages after sign-out.
- Customer attempts to change own profile role; must remain customer and be denied if role is changed.
- Owner-only dashboard and RPC access attempted by customer; server must deny regardless of UI visibility.
- Owner MFA enrollment and recovery policy after MFA is configured.

Release actions still pending:
- Add password recovery/update UI.
- Harden login error handling and loading state.
- Decide whether magic-link signup is allowed; require profile completion if it is.
- Enable leaked-password protection after controlled compatibility testing.
- Review Auth dashboard settings directly in Supabase Dashboard.

No live Auth flow was executed. No Auth settings, accounts, sessions, profiles, triggers, policies, grants, secrets or production data were changed.


## Authentication & password recovery regression tests

| ID | Scenario | Expected result |
|---|---|---|
| AUTH-01 | Sign in with valid email/password | Button disables while pending; successful sign-in refreshes account UI. |
| AUTH-02 | Sign in with wrong password | Generic credential error; no raw account-existence disclosure; button re-enables. |
| AUTH-03 | Sign-in network failure | Friendly retry message; button re-enables; no unhandled rejection. |
| AUTH-04 | Open Forgot password | Reset panel appears and reuses the sign-in email if entered. |
| AUTH-05 | Request reset with invalid email | Client validation; no request sent. |
| AUTH-06 | Request reset for registered or unregistered email | Same neutral confirmation copy; no account enumeration. |
| AUTH-07 | Reset redirect URL not allow-listed | Clear failure state; verify dashboard allow-list before retest. |
| AUTH-08 | Open valid reset link | Supabase emits PASSWORD_RECOVERY and new-password panel appears. |
| AUTH-09 | Submit password shorter than 8 characters | Client rejects; updateUser is not called. |
| AUTH-10 | Submit mismatched password confirmation | Client rejects; updateUser is not called. |
| AUTH-11 | Submit valid matching new password | updateUser succeeds; success message appears; no password is logged or displayed. |
| AUTH-12 | Expired, reused or malformed recovery link | No password update; user is prompted to request a fresh link. |
| AUTH-13 | Refresh after recovery callback | Recovery UI remains available only while valid recovery session exists; no false success. |
| AUTH-14 | Customer/Owner role separation after reset | Password reset does not change role or permissions. |
| AUTH-15 | Regression: signup, confirmation resend, magic link, sign-out | Existing flows continue to work. |

All AUTH tests above are pending real browser/device execution in an isolated environment. Do not test against real customer accounts.

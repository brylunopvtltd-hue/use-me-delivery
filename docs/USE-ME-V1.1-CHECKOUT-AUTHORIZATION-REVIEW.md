# USE ME v1.1 — Checkout and Authorization Review

Review date: 2026-12-15
Environment: Supabase project `woytuayeuyfvucttvosw` (read-only inspection only)
Code baseline: `release/v1.0-preparation`
Status: reviewed selected critical RPCs; no database changes performed.

## Marketplace checkout flow

### Idempotent order creation
The client calls `place_marketplace_order_once` with a request UUID. The database function:
- Requires a signed-in user and non-null request UUID.
- Inserts a request record and locks the request row.
- Verifies the request belongs to the current `auth.uid()`.
- Returns the existing order when that request already has one.
- Otherwise delegates to the server-side marketplace order function and records the resulting order ID.

This means reusing the same request UUID from a different account is rejected rather than returning another customer's order.

### v1.1 client retry-key bug fixed
The original browser retry fingerprint used one sessionStorage key per order type but did not include the signed-in customer ID. If a customer signed out and a different customer used the same tab with identical order details, the browser could reuse the previous UUID. The database correctly rejected the cross-account key, preventing order disclosure, but the second customer's checkout was blocked until a new key was generated.

The release branch now includes the authenticated customer's ID in both marketplace and service-order retry fingerprints. This changes only the client-side fingerprint; the database continues to enforce request ownership. The release verification script checks both call sites, and the GitHub Actions source-reconstruction + integrity workflow passed after the patch.

### Server-side marketplace validation
The underlying `place_marketplace_order` function was inspected. It:
- Requires authentication and checks the Owner marketplace-enabled setting.
- Validates recipient details and numeric delivery bounds.
- Requires an approved shop with configured pickup details.
- Requires a JSON array of 1–50 items and quantities between 1 and 100.
- Locks product rows, checks active status, shop ownership and available stock.
- Checks aggregate quantity when the same product appears more than once.
- Calculates item subtotal from current database product prices, not client prices.
- Reserves stock and creates owner/customer notifications in the same database transaction.

### Final quote and order status
- `confirm_order_quote` requires `public.is_owner()`, rejects closed/already-quoted orders and bounds the final delivery fee.
- Marketplace item subtotal cannot be overridden by the quote call.
- `set_order_status` requires owner permission, enforces allowed status transitions, requires a confirmed quote before accepting a pending order, restores marketplace stock on cancellation, and writes status events/notifications.
- `set_shop_approval` requires owner permission and requires pickup address/contact details before approval.

## Security advisor findings — triage, not bulk changes

The current Supabase security advisor reports warning-level findings, including:
- 5 anonymous-callable SECURITY DEFINER functions.
- 65 authenticated-callable SECURITY DEFINER functions.
- Leaked-password protection disabled.
- `pg_net` installed in the public schema.

The five anonymous-callable functions were inspected individually:
- `useme_claim_push_jobs` and `useme_complete_push_jobs` require a dispatcher key of at least 32 characters and validate it against a SHA-256 hash stored in a private configuration row. These are privileged push-dispatch endpoints; the key must remain server-side and must never be shipped to browser/native clients.
- `useme_get_public_payment_settings` returns payment details only when bank transfer is enabled, along with customer-facing payment instructions.
- `useme_public_config` returns intended public service configuration fields.
- `useme_v9_public_reviews` returns only approved reviews, limited to the latest 30 for a product.

These warnings are not, by themselves, proof of exploitable vulnerabilities. Do not revoke grants or convert all SECURITY DEFINER functions in bulk; doing so could break legitimate workflows. Each remaining function requires a separate body, caller and permission review.

## Remaining verification
- Inspect the server-side push dispatcher implementation and prove the dispatcher key is not present in any client asset or public Worker bundle.
- Review all remaining SECURITY DEFINER functions, especially staff/owner role boundaries and functions that return personal or location data. The connected project currently lists four active Edge Functions; none is named as a push dispatcher, so the actual dispatcher runtime still needs to be located and inspected.
- Test duplicate checkout, concurrent stock updates, account switching in one browser tab, payment-method failure after order creation, and retry after network loss in a non-production environment.
- Confirm the current advisor findings after any separately approved remediation.

## Change record
No Supabase SQL, grants, auth settings, data, storage objects or production configuration were modified during this review.

# USE ME v1.1 — Bank-transfer lifecycle review

Date: 2026-12-15
Supabase project inspected: `woytuayeuyfvucttvosw` (read-only)
Branch: `release/v1.0-preparation`

## Findings

### 1. Direct INSERT bypass on payment submissions

The `useme_payment_submissions` table grants INSERT to `anon` and `authenticated`, and its customer INSERT RLS policy only checks that `customer_id=auth.uid()` and the order belongs to the caller. It does not enforce the RPC's amount, method, payment state, receipt ownership, or server-managed verification fields.

The deployed customer UI uploads a receipt to the private `useme-payment-receipts` bucket and calls `useme_customer_submit_payment_reference(...)`. No direct table INSERT was found in the deployed Worker bundle. The RPC is SECURITY DEFINER, owned by postgres, and executable by authenticated.

### 2. Closed-order and state validation gaps

The existing `useme_customer_set_payment_method` function checks customer ownership and payment verification, but does not reject cancelled/delivered orders or an existing pending verification.

The existing `useme_customer_submit_payment_reference` function checks customer ownership, quote confirmation, bank transfer enablement and amount equality, but does not reject cancelled/delivered orders, require the order to be in an eligible bank-transfer state, or prevent a second pending submission. The deployed UI gate checks quote confirmation and whether status is pending_verification, but does not include a closed-order guard in that payment control.

Because `set_order_status` allows cancellation while a payment remains awaiting transfer, a customer could attempt to submit a new transfer for a cancelled order. The Owner review function would accept a pending-verification bank transfer without checking the order status. This is a real server-side validation gap; no attempt was made to exploit it.

### 3. Receipt storage controls observed

The `useme-payment-receipts` bucket is private, has a 5 MiB size limit and permits JPEG, PNG, WebP and PDF. Storage policies constrain uploads to a path shaped as `user_id/order_id/file` and require that the order belongs to that user and is in an allowed bank-transfer state. The Owner and the owning customer can read eligible receipts. These controls are preserved.

### 4. Current data counts

Read-only counts at inspection time:
- Pending payment submissions: 0.
- Pending duplicate groups: 0.
- No records were inserted or changed.

## Prepared correction

Migration:
`release-source/migrations/20261215_v11_bank_transfer_hardening.sql`

It:
1. Revokes direct INSERT from anon/authenticated and drops the weaker customer INSERT policy, leaving the validated RPC as the customer-facing submission path.
2. Prevents payment-method changes for cancelled/delivered orders and while a payment is under review.
3. Restricts new bank-transfer submissions to non-closed orders in `awaiting_transfer` or `payment_rejected` state.
4. Blocks duplicate pending submissions for the same order.
5. Requires a matching uploaded receipt object in the private bucket under the authenticated user's order-specific path.
6. Preserves existing Owner verification logic and the current storage policies.

The migration replaces the existing RPC bodies while preserving their signatures, SECURITY DEFINER status and intended authenticated EXECUTE grants.

## Required non-production tests

- Valid receipt for an eligible, quoted bank-transfer order succeeds.
- Cancelled/delivered orders cannot change payment method or submit a new transfer.
- COD, unpaid/unquoted, wrong amount, already paid, pending-verification and duplicate submissions are rejected.
- Missing receipt, nonexistent receipt, foreign user's path and another order's path are rejected.
- Rejected transfer can be resubmitted after the order is in `payment_rejected`.
- Owner can still review genuine pending bank transfers.
- COD workflow and private receipt visibility remain unchanged.

## Release status and safety

This is a source/catalog audit and a prepared patch, not a completed production fix. No database write, migration, policy change, storage change, Worker deployment, payment verification or customer-data operation was performed. Apply only after isolated tests, backup/rollback planning and explicit Owner approval.

# USE ME v1.1 — Refund tenant-isolation review

Date: 2026-12-15
Environment inspected: Supabase project `woytuayeuyfvucttvosw` (read-only metadata/catalog inspection)
Branch: `release/v1.0-preparation`

## Finding

**Severity: High — cross-seller refund-request visibility through a mismatched shop reference**

The `public.useme_refund_requests` table has:
- an authenticated INSERT grant;
- an INSERT RLS policy named `useme_refunds_customer_insert`;
- a seller SELECT policy that exposes rows when `refund_requests.shop_id` belongs to the authenticated seller.

The original INSERT policy required `customer_id = auth.uid()` and verified that `order_id` belonged to that customer. It did **not** require `refund_requests.shop_id` to match the `shop_id` on that same order.

The table has a nullable `shop_id` foreign key to `shops(id)`, but no constraint tying it to `orders.shop_id`. No trigger on `useme_refund_requests` was found that fills or validates this value.

The intended RPC `useme_customer_request_refund` is safer: it loads the caller's own order and inserts the order's actual `shop_id`. However, the direct authenticated INSERT grant and RLS policy provide a separate insert path that does not enforce the same relationship.

## Potential impact

A signed-in customer could attempt to create a refund-request row for their own order while supplying a different existing shop's ID. If accepted, that other shop's seller SELECT policy could expose the refund row, including its reason and requested amount, to the unrelated seller. The seller recommendation RPC also trusts the row's `shop_id` when deciding which shop owner may recommend the refund.

This is a policy-level tenant-isolation defect identified from catalog definitions and grants. No exploit was executed, no customer records were read, and no test rows were inserted.

## Prepared correction

SQL patch:
`release-source/migrations/20261215_v11_refund_shop_scope.sql`

The replacement INSERT policy requires all of the following:
1. `customer_id = auth.uid()`;
2. `shop_id IS NOT NULL`;
3. the order belongs to the caller;
4. the refund row's `shop_id` exactly matches the order's `shop_id`.

This preserves the intended marketplace-only refund workflow while preventing a customer from assigning their refund request to another seller.

## Required validation before production

Run only in an isolated non-production Supabase project:
- correct owner/order/shop combination is accepted;
- wrong shop ID is rejected;
- another customer's order is rejected;
- NULL shop ID is rejected;
- seller B cannot see seller A's refund request;
- `useme_customer_request_refund` still creates a request with the correct shop ID;
- owner refund decision and seller recommendation flows still work.

After tests pass, prepare a separate production change request with backup/rollback steps and obtain explicit owner approval. The SQL patch has **not** been applied to production.

## Safety

No production database write, policy change, migration, data insert/update/delete, Worker deployment, or secret change was performed during this review.


## Further validation — direct table INSERT bypass

A deeper review confirmed this is broader than a mismatched shop reference:

- `anon` and `authenticated` currently have table-level INSERT privileges on `useme_refund_requests`.
- The original RLS INSERT policy did not enforce the RPC's full validation, and the table has no trigger to populate or validate server-managed fields.
- The deployed customer UI calls `c.rpc('useme_customer_request_refund', ...)`; a search of the deployed Worker bundle found no direct `.insert()` call on `useme_refund_requests`.
- The RPC is `SECURITY DEFINER`, owned by `postgres`, and executable by `authenticated`. It validates the customer's own order, delivered status, paid status, marketplace shop, requested amount bounds and duplicate pending request before inserting the actual order shop ID.
- The table has no unique index preventing multiple pending refund rows for one order. The RPC checks this under an order row lock, but direct table inserts bypass that logic.

Therefore the safer correction is **not** to expand the weak INSERT policy. The prepared patch now revokes direct INSERT from `anon` and `authenticated`, and drops the INSERT policy, leaving the validated RPC as the sole customer-facing creation path. Seller/owner/customer read policies and the RPC remain unchanged.

The deployed bundle search is evidence about the current client implementation, not a substitute for isolated testing. Confirm the RPC workflow and direct-insert denial in a non-production environment before production rollout.

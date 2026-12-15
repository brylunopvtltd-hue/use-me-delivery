# USE ME v1.1 — Product source and seller-settlement metadata review

Date: 2026-12-15  
Status: finding confirmed from read-only production catalog inspection; correction prepared, not applied or tested.

## Finding

The `products` table has an authenticated seller-management RLS policy with `FOR ALL` and both `USING` and `WITH CHECK` based on `owns_shop(shop_id) OR is_owner()`. This correctly scopes ordinary product management to a seller's own shop.

However, the existing `useme_protect_product_commission_fields` trigger only blocks non-Owner changes to `commission_type` and `commission_value`, and it runs only on UPDATE. The seller policy therefore does not itself protect the other accounting/source fields:

- `useme_product_source`
- `purchase_cost_lkr`
- `seller_agreed_lkr`

The order-item snapshot trigger copies `products.useme_product_source` into `order_items.source_snapshot`. The Owner settlement RPC calculates seller payable only from delivered, paid partner items where `source_snapshot='partner'` and the seller ID matches the shop owner.

Consequently, a seller with direct authenticated product UPDATE access could attempt to change a product's source classification from `partner` to another value before a later checkout. That could cause later order items to be excluded from partner settlement calculation. The existing commission guard does not cover this field. A seller could also populate or alter internal cost/agreed-price metadata, even though those fields are platform accounting metadata.

## Evidence from read-only catalog

- `products` RLS is enabled.
- Seller product policy is `FOR ALL`, scoped to owned shop or platform Owner.
- Authenticated role has product INSERT and UPDATE table privileges; RLS and triggers provide the actual row/field controls.
- Existing protection trigger is `BEFORE UPDATE` and compares only commission type/value.
- `order_items` has a `BEFORE INSERT` commission/source snapshot trigger.
- Settlement RPC filters to `source_snapshot='partner'` and uses the snapshot seller ID.
- Current source inventory observed: 2,009 products, all classified as `partner`; 8 active, 2,001 inactive. No product rows were changed during the audit.

## Prepared correction

Migration: `release-source/migrations/20261215_v11_product_financial_metadata_guard.sql`

The migration replaces the existing trigger function and runs it on INSERT and UPDATE. Non-Owner sellers may create ordinary partner products using default commission values and null internal cost fields, and may continue updating ordinary listing fields. They cannot set or change commission, source classification, purchase cost, or seller-agreed metadata. The platform Owner retains these controls.

## Required isolated tests

1. Seller can create a standard partner product using defaults.
2. Seller cannot create a product with source other than `partner`.
3. Seller cannot set purchase cost or seller-agreed metadata.
4. Seller cannot set non-default commission values.
5. Seller can still edit ordinary product listing fields subject to existing RLS and validation triggers.
6. Seller cannot change protected fields after creation.
7. Owner can set and update all protected fields.
8. Order-item snapshots reflect the protected product metadata.
9. Synthetic paid/delivered order settlement totals reconcile before and after the patch.

## Operational boundaries

- No SQL was executed to change production.
- No product/order/payment/refund/settlement data was inserted, updated or deleted.
- Migration has not been run in an isolated test project; SQL behavior remains unverified.
- Do not apply to production until isolated tests pass and a backup/rollback plan is reviewed.

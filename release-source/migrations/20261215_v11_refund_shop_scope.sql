-- USE ME v1.1: enforce refund-request shop/order tenant consistency.
-- Prepared on 2026-12-15 from a read-only policy/grant audit.
-- NOT APPLIED to production. Review and test in an isolated Supabase project first.
--
-- Finding:
-- The previous INSERT policy checked customer_id = auth.uid() and that the
-- order belonged to the customer, but did not require refund_requests.shop_id
-- to equal orders.shop_id. Authenticated users have INSERT on this table.
-- Sellers can SELECT refund rows whose shop_id belongs to their shop.
--
-- Expected behavior:
-- A customer may insert a refund request only for their own order and only
-- with the exact non-NULL shop_id attached to that order.

begin;

drop policy if exists useme_refunds_customer_insert
  on public.useme_refund_requests;

create policy useme_refunds_customer_insert
  on public.useme_refund_requests
  for insert
  to authenticated
  with check (
    customer_id = (select auth.uid())
    and shop_id is not null
    and exists (
      select 1
      from public.orders as o
      where o.id = useme_refund_requests.order_id
        and o.customer_id = (select auth.uid())
        and o.shop_id = useme_refund_requests.shop_id
        and o.shop_id is not null
    )
  );

commit;

-- Post-apply verification (read-only):
-- select policyname, roles, cmd, with_check
-- from pg_policies
-- where schemaname = 'public'
--   and tablename = 'useme_refund_requests'
--   and policyname = 'useme_refunds_customer_insert';
--
-- Required isolated tests:
-- 1. Customer A inserts refund for A's own order with the correct shop_id: allow.
-- 2. Customer A inserts refund for A's own order with another shop_id: deny.
-- 3. Customer A inserts refund for Customer B's order: deny.
-- 4. Customer A inserts refund with NULL shop_id: deny.
-- 5. Seller B cannot see a refund request for Shop A's order.
-- 6. Existing customer-request-refund RPC still succeeds and records the order's
--    actual shop_id.
--
-- Rollback (only if the original policy must be restored after review):
-- drop policy if exists useme_refunds_customer_insert
--   on public.useme_refund_requests;
-- create policy useme_refunds_customer_insert
--   on public.useme_refund_requests
--   for insert
--   to authenticated
--   with check (
--     customer_id = auth.uid()
--     and exists (
--       select 1 from public.orders o
--       where o.id = useme_refund_requests.order_id
--         and o.customer_id = auth.uid()
--     )
--   );

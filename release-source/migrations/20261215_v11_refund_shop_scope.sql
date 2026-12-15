-- USE ME v1.1: close direct refund-table INSERT bypass.
-- Prepared 2026-12-15 from read-only production catalog/source inspection.
-- NOT APPLIED to production. Review and test in an isolated Supabase project.
--
-- Evidence:
-- * Deployed customer UI calls public.useme_customer_request_refund(...).
-- * No direct .insert() against useme_refund_requests was found in the deployed
--   Worker bundle.
-- * The RPC is SECURITY DEFINER, owned by postgres, and EXECUTE is granted to
--   authenticated. It verifies customer/order ownership, delivered status,
--   paid status, marketplace shop, amount bounds and existing pending requests;
--   it writes the order's actual shop_id.
-- * The table currently grants INSERT to anon and authenticated. The INSERT RLS
--   policy does not enforce the full RPC validation, and permits a caller to
--   supply unrelated shop_id / forged decision and payment fields.
--
-- Correction: make the validated RPC the only customer-facing insert path.
-- Keep seller/owner/customer SELECT policies and the RPC itself unchanged.

begin;

revoke insert on table public.useme_refund_requests from anon, authenticated;

drop policy if exists useme_refunds_customer_insert
  on public.useme_refund_requests;

commit;

-- Read-only verification after applying in a non-production environment:
-- select has_table_privilege('authenticated',
--   'public.useme_refund_requests','INSERT') as authenticated_can_insert,
--   has_table_privilege('anon',
--   'public.useme_refund_requests','INSERT') as anon_can_insert,
--   has_function_privilege('authenticated',
--   'public.useme_customer_request_refund(uuid,text,numeric)','EXECUTE')
--   as authenticated_can_call_rpc;
--
-- Expected: authenticated_can_insert=false, anon_can_insert=false,
-- authenticated_can_call_rpc=true.
--
-- Required isolated tests:
-- 1. Customer UI refund request succeeds through the RPC for own delivered,
--    paid marketplace order.
-- 2. RPC rejects another customer's order, non-delivered order, unpaid order,
--    non-marketplace order, invalid amount and too-short reason.
-- 3. Direct INSERT as authenticated and anon is denied.
-- 4. Seller A can see only refund requests for Seller A's shop.
-- 5. Seller recommendation and Owner decision/payout review remain functional.
--
-- This migration is intentionally not paired with an insecure rollback that
-- restores direct table INSERT. If application behavior differs from the
-- deployed bundle, stop and redesign before production rollout.

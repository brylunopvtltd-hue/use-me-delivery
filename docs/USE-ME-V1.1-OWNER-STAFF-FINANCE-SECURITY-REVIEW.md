# USE ME v1.1 — Owner / Staff RBAC and Finance Security Review

Date: 2026-12-15  
Status: read-only production catalog and function review. No database changes.

## Summary

The inspected Owner/Staff permission controls and seller settlement controls are generally well-separated at the database layer. No active V4 staff memberships or assignments exist in the current project, so live staff-role behavior cannot be tested with real role accounts.

## Findings that passed static inspection

### V4 Owner / Staff permissions
- V4 role catalogue currently contains eight active role definitions: catalogue moderator, delivery assistant, finance assistant, marketing staff, operations assistant, order coordinator, purchase assistant and support agent.
- Permission catalogue marks private audit, financials, private orders, order quote/status, settings, shop approval and staff management as Owner-only.
- Scoped catalogue permissions require a matching active shop/product scope.
- `useme_v4_has_permission` checks active membership state, membership start/expiry, role assignment start/expiry, active role, role-permission mapping and matching non-expired resource scope.
- V4 role/membership/scope tables expose SELECT to authenticated users only through Owner read policies; no authenticated direct write policies/grants were found in the inspected V4 tables.
- Owner mutation RPCs (`useme_v4_owner_assign_role`, `useme_v4_owner_set_membership`, `useme_v4_owner_set_scope`, `useme_v4_owner_set_role_permission`, role create/revoke) each include a server-side `auth.uid()` and `is_owner()` check and write an Owner audit event.
- Current counts: 0 V4 memberships; 0 active staff memberships; no active role assignments. No real staff test identity exists in the project.

### Legacy limited staff permissions
- Legacy announcement and catalogue actions call `useme_can_manage_announcements()` and `useme_can_review_catalogue()`.
- Both helpers allow Owner or the corresponding explicit staff boolean only.
- `useme_staff_permissions` has authenticated SELECT only; direct authenticated INSERT/UPDATE/DELETE was not granted in the inspected grants. Owner-only `useme_owner_grant_staff` writes the flags and audit event.
- Catalogue review revalidates product existence and, when publishing, requires image, stock and approved shop pickup details.
- Announcement writes validate title/body lengths and audit the operation.

### Finance and settlement
- `useme_owner_create_seller_settlement` checks Owner identity, approved shop, valid period (maximum 366 days, not future), adjustment bounds, overlapping settlement periods, delivered+paid orders, partner source snapshots and seller snapshot identity. Missing commission/payable snapshots block settlement.
- `useme_owner_mark_seller_settlement_paid` checks Owner identity, locks the settlement row, validates a real payment reference, and permits only pending/approved states before marking paid and writing an audit event.
- Seller settlement SELECT is limited to the seller who owns the matching shop. Owner has the write policy. No seller settlement write policy exists.
- Refund decisions/payment recording and bank-payment review functions inspected all include Owner checks.
- Owner directory function includes Owner authorization before returning account directory details.

### SECURITY DEFINER and RLS checks
- 86 public-schema SECURITY DEFINER functions were counted; all 86 have a fixed function-level search_path.
- Advisor warnings for authenticated-callable SECURITY DEFINER functions are not proof of a bypass by themselves. The inspected Owner RPCs have explicit server-side Owner checks; customer/seller RPCs have caller/tenant checks. Do not bulk revoke EXECUTE.
- Eight tables have RLS enabled with no policies and no anon/authenticated table grants in the inspected catalog; they are currently service_role/postgres-only internal tables, so the advisor INFO is expected rather than a public exposure.
- Advisor still reports `pg_net` installed in public schema (WARN) and leaked-password protection disabled (WARN); these are project-level hardening items, not evidence of an Owner/Staff privilege bypass.
- Five anon-callable SECURITY DEFINER functions remain individually sensitive: two push queue RPCs require the dispatcher key/hash; three are public-facing configuration/payment-display/review endpoints. Earlier push audit found the expected dispatcher config row absent and no dispatcher identified. Keep queue RPC keys server-side and do not change grants until dispatcher caller is located.

## Workflow requiring product-owner decision

`set_order_status` allows Owner cancellation from pending, accepted, preparing, ready or out-for-delivery states. `useme_owner_review_bank_payment` verifies a pending bank transfer based on payment method and payment status, but does not check whether the order has since been cancelled.

A customer may therefore submit a transfer, the Owner may cancel the order while verification is pending, and a later review could mark the cancelled order as paid. This can be a legitimate receipt-reconciliation case if money arrived before/after cancellation, so automatically rejecting the verification may hide real money received. The product needs an explicit cancelled-order payment-reconciliation/refund path before changing this function.

Current read-only count: 0 bank-transfer orders in pending_verification state, so no current order was found in this condition.

## Required isolated regression tests

1. Owner can grant/revoke roles, memberships and resource scopes.
2. Staff without active membership cannot access any permission.
3. Expired membership, expired assignment, inactive role and expired scope all deny access.
4. Staff cannot delegate Owner-only permissions or directly write V4 permission tables.
5. Staff with catalogue scope can only review the exact assigned shop/product; unrelated resource denied.
6. Staff announcement/catalogue booleans grant only their respective legacy actions.
7. Staff cannot create, approve or mark seller settlements paid.
8. Seller can read only own settlement rows and cannot write settlement rows.
9. Owner settlement creation rejects overlapping periods, non-approved shops, future/overlong periods and missing snapshots.
10. Settlement paid action rejects unknown references, already-paid/cancelled states and unauthorized roles.
11. Bank transfer submitted -> Owner cancels -> review flow must follow an explicitly approved reconciliation policy.
12. Owner directory and audit data remain Owner-only.

## Operational boundaries

- Read-only queries only; no test users or rows created.
- No policies, grants, functions, Auth settings, extensions or production data changed.
- No isolated non-production project/test accounts currently available.
- Do not claim full live RBAC or browser verification until dedicated Owner and Staff test accounts are provisioned in a separate test project.
